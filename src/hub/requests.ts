// "Start a workstream" requests: a message from Home to a chosen session, held for a few seconds
// (undo), then sent with the direct waker. The session answers by calling create_workstream with
// the request id, which links the new workstream to the request. Kept under <root>/_requests/ (a
// directory without a page, so the workstream listing skips it).
import { mkdirSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import type { RequestState } from "@status-hub/contract"
import { HubError, notFound } from "@status-hub/rules"
import { eventId } from "../store/ids.ts"
import { writeAtomic } from "../store/store.ts"
import type { WakeResult, Waker } from "./wake.ts"

export const MAX_REQUEST_TEXT = 8000
export const MAX_SUBJECT = 120

export type RequestRecord = {
  id: string
  at: string
  holdUntil: string
  state: RequestState
  to: string
  subject: string
  text: string
  // Upload names of pictures attached to the request (read with get_asset).
  images?: string[]
  wake: WakeResult | null
  sentAt?: string
  // The workstream the session created for this request.
  workstream?: string
}

export type RequestChange = { id: string; state: RequestState; workstream?: string }

export class Requests {
  private readonly dir: string
  private readonly holds = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly sending = new Set<Promise<void>>()
  private last = 0

  constructor(
    root: string,
    private readonly wake: Waker,
    private readonly holdMs: () => number,
    private readonly graceMs: () => number,
    private readonly emit: (change: RequestChange) => void,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.dir = join(root, "_requests")
    mkdirSync(this.dir, { recursive: true })
  }

  all(): RequestRecord[] {
    const found: RequestRecord[] = []
    let names: string[] = []
    try {
      names = readdirSync(this.dir)
    } catch {
      // The directory is gone (the data root was removed): there are no requests.
    }
    for (const name of names) {
      if (!name.endsWith(".json")) continue
      try {
        found.push(JSON.parse(readFileSync(join(this.dir, name), "utf8")) as RequestRecord)
      } catch {
        console.error(`status-hub: skipping an unreadable request ${name}`)
      }
    }
    return found.sort((a, b) => a.at.localeCompare(b.at))
  }

  get(id: string): RequestRecord | undefined {
    return this.all().find((r) => r.id === id)
  }

  // The session the user last sent a request to, for the To default.
  lastRecipient(): string | null {
    return (
      this.all()
        .filter((r) => r.state !== "undone")
        .at(-1)?.to ?? null
    )
  }

  // Stores the request and holds the wake for holdMs. The caller has checked `to`. With `id`, one
  // the viewer made: the same id again gets the request already stored.
  submit(input: {
    id?: string
    to: string
    text: string
    subject?: string
    images?: string[]
  }): RequestRecord {
    const text = input.text.trim()
    const images = input.images ?? []
    if (!text && images.length === 0) throw new HubError("write a message first")
    if (text.length > MAX_REQUEST_TEXT) {
      throw new HubError(`the message is longer than ${MAX_REQUEST_TEXT} characters`)
    }
    const subject = (input.subject ?? "").trim()
    if (subject.length > MAX_SUBJECT) {
      throw new HubError(`the subject is longer than ${MAX_SUBJECT} characters`)
    }
    this.last = Math.max(this.now().getTime(), this.last + 1)
    const at = new Date(this.last)
    const record: RequestRecord = {
      id: input.id ?? `req_${eventId(at)}`,
      at: at.toISOString(),
      holdUntil: new Date(at.getTime() + this.holdMs()).toISOString(),
      state: "held",
      to: input.to,
      subject,
      text,
      ...(images.length > 0 ? { images } : {}),
      wake: null,
    }
    this.write(record)
    this.emit({ id: record.id, state: "held" })
    this.hold(record.id)
    return record
  }

  // The request a viewer's id already made, if any; an id the user took back is refused.
  repeat(id: string): RequestRecord | undefined {
    if (!/^req_[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) throw new HubError(`"${id}" is not a request id`)
    const record = this.get(id)
    if (record?.state === "undone") throw new HubError(`request "${id}" was undone`, 409)
    return record
  }

  // Removes a request that is still in its hold. Nothing is sent.
  undo(id: string): void {
    const record = this.need(id)
    if (record.state === "undone") return
    const over = this.now().getTime() - this.graceMs() >= Date.parse(record.holdUntil)
    if (record.state !== "held" || over) {
      throw new HubError(`request "${id}" was already sent; it can no longer be undone`, 409)
    }
    this.cancel(id)
    this.write({ ...record, state: "undone" })
    this.emit({ id, state: "undone" })
  }

  // Sends a request that was not delivered, or has waited with no workstream, again now. `to`
  // moves it to another session (the caller has checked it).
  retry(id: string, to?: string): void {
    const record = this.need(id)
    if (record.state !== "undelivered" && record.state !== "waiting") {
      throw new HubError(
        `request "${id}" is ${record.state}; only an undelivered or waiting one can be sent again`,
        409,
      )
    }
    if (to) this.write({ ...record, to })
    void this.send(id)
  }

  // The request an agent names in create_workstream. Throws when it cannot start a workstream.
  check(id: string): RequestRecord {
    const record = this.get(id)
    if (!record) throw new HubError(`no request "${id}"; pass the request id from the message`)
    if (record.state === "started") {
      throw new HubError(
        `request "${id}" already started workstream "${record.workstream}"; use that workstream`,
        409,
      )
    }
    if (record.state === "undone") {
      throw new HubError(`request "${id}" was withdrawn by the user; do not start it`, 409)
    }
    return record
  }

  start(id: string, workstream: string): void {
    const record = this.need(id)
    this.cancel(id)
    this.write({ ...record, state: "started", workstream })
    this.emit({ id, state: "started", workstream })
  }

  // Sends every request still held when the process stopped, and waits for the wakes.
  async flushHeld(): Promise<void> {
    for (const record of this.all()) {
      if (record.state === "held") void this.send(record.id)
    }
    while (this.sending.size > 0) await Promise.all([...this.sending])
  }

  private hold(id: string): void {
    this.holds.set(
      id,
      setTimeout(() => void this.send(id), Math.max(0, this.holdMs() + this.graceMs())),
    )
  }

  private cancel(id: string): void {
    const timer = this.holds.get(id)
    if (timer) clearTimeout(timer)
    this.holds.delete(id)
  }

  private send(id: string): Promise<void> {
    this.cancel(id)
    const run = this.deliver(id).catch((error) => console.error(error))
    this.sending.add(run)
    void run.finally(() => this.sending.delete(run))
    return run
  }

  private async deliver(id: string): Promise<void> {
    const record = this.get(id)
    if (!record || !["held", "undelivered", "waiting"].includes(record.state)) return
    let wake: WakeResult
    try {
      wake = await this.wake(record.to, requestPrompt(record))
    } catch (error) {
      wake = { delivered: false, reason: (error as Error).message }
    }
    // The session may have created the workstream while the wake was in flight.
    const fresh = this.get(id)
    if (!fresh || fresh.state === "started" || fresh.state === "undone") return
    const state = wake.delivered ? "waiting" : "undelivered"
    this.write({
      ...fresh,
      state,
      wake,
      ...(wake.delivered ? { sentAt: this.now().toISOString() } : {}),
    })
    this.emit({ id, state })
  }

  private need(id: string): RequestRecord {
    const record = this.get(id)
    if (!record) throw notFound(`request "${id}"`)
    return record
  }

  private write(record: RequestRecord): void {
    writeAtomic(join(this.dir, `${record.id}.json`), `${JSON.stringify(record, null, 2)}\n`)
  }
}

// What the session receives. The first line is the ask; the rest is how to answer it.
export function requestPrompt(record: RequestRecord): string {
  const lines = [
    "Please start a workstream based on this message:",
    "",
    `Request: ${record.id}`,
    ...(record.subject ? [`Subject: ${record.subject}`] : []),
    "From: the user, via Threadwrangler",
    "",
    record.text || "(no text; see the attached images)",
    ...(record.images?.length
      ? [
          "",
          `Attached ${record.images.length === 1 ? "image" : "images"}: ${record.images.join(", ")}.`,
          `Read each one with get_asset(request "${record.id}", asset <name>).`,
        ]
      : []),
    "",
    `Create the workstream with create_workstream and pass request: "${record.id}", so the user's`,
    "Home shows it as the answer to this message. Use the subject as the title if it fits, else",
    "name it. If this belongs to another project or you cannot take it on, still create it and say",
    "why in its first block, so the user gets an answer on Home.",
  ]
  return lines.join("\n")
}
