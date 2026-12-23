// Sends one generic push when a workstream newly needs the user, or finishes if the user asked for
// that. While it is quiet the news is held, and one summary goes out when quiet ends. Opt-in: with
// no registered token nothing leaves the hub.
import { join } from "node:path"
import type { Settings } from "@status-hub/contract"
import { quietState, summaryText } from "@status-hub/core"
import { HubError } from "../hub/errors.ts"
import { readJsonFile, writeJsonFile } from "../settings/file.ts"
import type { PushProvider } from "./expo.ts"
import { PushTokens } from "./tokens.ts"

export const PUSH_TITLE = "Threadwrangler"
export const PUSH_BODY = "A workstream needs you"
export const FINISHED_BODY = "A workstream finished"
// A workstream that flips back and forth does not buzz the phone each time.
const COOLDOWN_MS = 60_000
// Expo advises asking for receipts after 15 minutes and drops them after a day.
const RECEIPT_AFTER_MS = 15 * 60_000
const RECEIPT_KEEP_MS = 24 * 60 * 60_000

// How often the hub looks whether quiet has ended. A clock that jumps or a machine that slept is
// caught at the next look.
const TICK_MS = 20_000
const TEST_EVERY_MS = 10_000
const TEST_BODY = "Test: notifications reach this device"
// A tapped summary names no workstream: it opens Home.
const HOME_REF = "home"

// "replied": a reply ended a snooze and left nothing to answer.
type News = "needs" | "finished" | "replied"
type Held = Record<News, string[]>
type Rules = Omit<Settings, "nudgeMinutes" | "undoSeconds" | "languages" | "model" | "zoneMode">

const NEVER_QUIET: Rules = {
  quietDays: [],
  windows: [],
  zone: "UTC",
  pauseUntil: null,
  skipUntil: null,
  after: "summary",
  notify: { needs: true, finished: false },
}

// What this needs of the hub.
export type Watched = {
  subscribe(
    listener: (change: { workstream: string; quiet?: boolean; woke?: boolean }) => void,
  ): () => void
  workstreamIds(): string[]
  needsUser(id: string): boolean
  finished(id: string): boolean
  shelved(id: string): boolean
}

export class Push {
  readonly tokens: PushTokens
  private readonly needing = new Set<string>()
  private readonly done = new Set<string>()
  // What came in while it was quiet, kept in held.json so a restart does not lose it.
  private held: Held
  private readonly heldPath: string
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly testedAt = new Map<string, number>()
  private readonly sentAt = new Map<string, number>()
  private tickets: { id: string; token: string; at: number }[] = []
  private readonly pending = new Set<Promise<void>>()
  private readonly stop: () => void

  constructor(
    root: string,
    private readonly hub: Watched,
    private readonly provider: PushProvider,
    private readonly now: () => number = Date.now,
    private readonly rules: () => Rules = () => NEVER_QUIET,
  ) {
    this.tokens = new PushTokens(root)
    this.heldPath = join(root, "held.json")
    const { needs, finished, replied } = readJsonFile<Held>(this.heldPath)
    this.held = {
      needs: Array.isArray(needs) ? needs : [],
      finished: Array.isArray(finished) ? finished : [],
      replied: Array.isArray(replied) ? replied : [],
    }
    // What already waits or is finished at start is not news.
    for (const id of hub.workstreamIds()) {
      if (hub.needsUser(id)) this.needing.add(id)
      if (hub.finished(id)) this.done.add(id)
    }
    this.stop = hub.subscribe((c) => this.changed(c.workstream, c.quiet, c.woke))
  }

  // Sends what a quiet time held, now and then from here on.
  start(): void {
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.timer.unref?.()
  }

  private changed(id: string, quiet?: boolean, woke?: boolean): void {
    if (!id) return
    // After the user's own move, the next new question buzzes even within the cooldown.
    if (quiet) this.sentAt.delete(`needs ${id}`)
    const needs = this.turned(this.needing, id, this.hub.needsUser(id))
    const finished = this.turned(this.done, id, this.hub.finished(id))
    if (quiet) return
    // One push for a change: a finish that also answers a snooze is told as a finish, if wanted.
    if (finished && this.rules().notify.finished) this.announce("finished", id)
    else if (needs) this.announce("needs", id)
    else if (woke) this.announce("replied", id)
  }

  // Keeps `set` in step, and says whether `id` has just joined it.
  private turned(set: Set<string>, id: string, is: boolean): boolean {
    const was = set.has(id)
    if (is) set.add(id)
    else set.delete(id)
    return is && !was
  }

  private announce(news: News, id: string): void {
    const rules = this.rules()
    if (
      !rules.notify[news === "finished" ? "finished" : "needs"] ||
      this.tokens.list().length === 0
    )
      return
    if (quietState(rules, this.now()).quiet) {
      if (this.held[news].includes(id)) return
      this.held[news].push(id)
      this.saveHeld()
      return
    }
    // A summary that is due goes first, so it does not count this one.
    this.tick()
    const key = `${news === "finished" ? news : "needs"} ${id}`
    if (this.now() - (this.sentAt.get(key) ?? -COOLDOWN_MS) < COOLDOWN_MS) return
    this.sentAt.set(key, this.now())
    const body = news === "finished" ? FINISHED_BODY : PUSH_BODY
    this.track(this.deliver(body, this.tokens.ref(id)))
  }

  // When quiet has ended: one summary of what still matters, or nothing.
  tick(): void {
    if (this.heldCount() === 0) return
    const rules = this.rules()
    if (quietState(rules, this.now()).quiet) return
    const { needs, finished, replied } = this.held
    // Cleared and saved first: a crash while sending must not send it twice.
    this.held = { needs: [], finished: [], replied: [] }
    this.saveHeld()
    if (rules.after !== "summary") return
    const done = rules.notify.finished ? finished.filter((id) => this.hub.finished(id)) : []
    const waiting = rules.notify.needs
      ? [
          ...needs.filter((id) => this.hub.needsUser(id)),
          ...replied.filter((id) => !this.hub.shelved(id) && !done.includes(id)),
        ]
      : []
    const text = summaryText(new Set(waiting).size, done.length)
    if (text) this.track(this.deliver(text, HOME_REF))
  }

  heldCount(): number {
    const { needs, finished, replied } = this.held
    return new Set([...needs, ...finished, ...replied]).size
  }

  // Sends only to the device that asks, whatever the rules say.
  async test(token: unknown): Promise<void> {
    const to = this.tokens.list().find((t) => t === token)
    if (!to) throw new HubError("this device is not registered for notifications", 404)
    if (this.now() - (this.testedAt.get(to) ?? -TEST_EVERY_MS) < TEST_EVERY_MS) {
      throw new HubError("a test was just sent; wait a moment", 429)
    }
    this.testedAt.set(to, this.now())
    try {
      const message = { to, title: PUSH_TITLE, body: TEST_BODY, data: { ref: HOME_REF } }
      if ((await this.provider.send(message)).gone) {
        this.tokens.remove(to)
        throw new Error("the device is gone")
      }
    } catch (error) {
      console.error(`status-hub: test push failed: ${(error as Error).message}`)
      throw new HubError("Not sent. The hub could not reach the push service.", 502)
    }
  }

  private saveHeld(): void {
    try {
      writeJsonFile(this.heldPath, this.held)
    } catch (error) {
      console.error(`status-hub: could not save held.json: ${(error as Error).message}`)
    }
  }

  private track(sending: Promise<void>): void {
    const work = sending.finally(() => this.pending.delete(work))
    this.pending.add(work)
  }

  // The workstream a push referred to, if it still exists.
  resolve(ref: string): string | undefined {
    return this.hub.workstreamIds().find((id) => this.tokens.ref(id) === ref)
  }

  private async deliver(body: string, ref: string): Promise<void> {
    await this.checkReceipts()
    for (const to of this.tokens.list()) {
      try {
        const message = { to, title: PUSH_TITLE, body, data: { ref } }
        const outcome = await this.provider.send(message)
        if (outcome.gone) this.tokens.remove(to)
        else if (outcome.ticket) {
          this.tickets.push({ id: outcome.ticket, token: to, at: this.now() })
        }
      } catch (error) {
        console.error(`status-hub: push failed: ${(error as Error).message}`)
      }
    }
  }

  private async checkReceipts(): Promise<void> {
    this.tickets = this.tickets.filter((t) => this.now() - t.at < RECEIPT_KEEP_MS)
    const due = this.tickets.filter((t) => this.now() - t.at >= RECEIPT_AFTER_MS).slice(0, 100)
    if (due.length === 0) return
    try {
      const { done, gone } = await this.provider.receipts(due.map((t) => t.id))
      for (const t of due) if (gone.includes(t.id)) this.tokens.remove(t.token)
      this.tickets = this.tickets.filter((t) => !done.includes(t.id))
    } catch (error) {
      console.error(`status-hub: push receipts failed: ${(error as Error).message}`)
    }
  }

  // Resolves when every send started so far has finished.
  async settled(): Promise<void> {
    await Promise.all(this.pending)
  }

  close(): void {
    clearInterval(this.timer)
    this.stop()
  }
}
