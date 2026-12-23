// Home's "start a workstream" desk: the sessions the user can send to, and the requests sent. The
// hub owns one and passes it the facts it needs (who owns and holds the pages); the HTTP layer
// calls it directly.
import { existsSync } from "node:fs"
import { basename, join } from "node:path"
import type {
  Holder,
  KnownSession,
  PageSession,
  RequestView,
  SessionsResponse,
} from "@status-hub/contract"
import { HubError } from "@status-hub/rules"
import { IMAGE_NAME, imageList } from "../shared/images.ts"
import { storeUpload } from "./assets.ts"
import type { RootOf } from "./owner.ts"
import { type RequestChange, type RequestRecord, Requests } from "./requests.ts"
import { SessionBook, type SessionProbe } from "./sessions.ts"
import type { Waker } from "./wake.ts"

export type DeskOptions = {
  root: string
  wake: Waker
  holdMs: () => number
  graceMs: number
  probe: SessionProbe
  roots: RootOf
  now: () => Date
  emit: (change: RequestChange) => void
  // The owner and holder of every workstream page.
  pages: () => { owner: string | null; holder: Holder | null | undefined }[]
}

const ROOT_RETRY_MS = 60 * 1000

export class Desk {
  private readonly book: SessionBook
  private readonly requests: Requests
  private readonly roots = new Map<string, { root: string; at: number; ok: boolean }>()

  constructor(private readonly options: DeskOptions) {
    this.book = new SessionBook(options.root, options.probe, options.now)
    this.requests = new Requests(
      options.root,
      options.wake,
      options.holdMs,
      () => options.graceMs,
      options.emit,
      options.now,
    )
  }

  // A call from this session: it counts as seen now.
  seen(session: string): void {
    this.book.seen(session)
  }

  // The main chat a session belongs to; the session itself when OpenCode cannot say.
  private async rootOf(session: string): Promise<string> {
    const hit = this.roots.get(session)
    const now = this.options.now().getTime()
    if (hit && (hit.ok || now - hit.at < ROOT_RETRY_MS)) return hit.root
    try {
      const root = await this.options.roots(session)
      this.roots.set(session, { root, at: now, ok: true })
      return root
    } catch {
      this.roots.set(session, { root: session, at: now, ok: false })
      return session
    }
  }

  async sessions(): Promise<SessionsResponse> {
    const known = await this.known()
    const last = this.requests.lastRecipient()
    const lastUsed = known.find((s) => s.id === last && s.status !== "gone")?.id ?? null
    return { sessions: known, lastUsed }
  }

  // The session a page's answers go to, as the page header names it.
  async session(owner: string): Promise<PageSession> {
    const id = await this.rootOf(owner)
    const probe = await this.book.info(id)
    return {
      id,
      title: probe.title || `session ${id.slice(-6)}`,
      project: probe.directory ? basename(probe.directory) : "",
      status: probe.status,
    }
  }

  private async known(): Promise<KnownSession[]> {
    const candidates = new Map<string, { workstreams: number }>()
    const add = async (session: string, workstreams = 0) => {
      const root = await this.rootOf(session)
      candidates.set(root, { workstreams: (candidates.get(root)?.workstreams ?? 0) + workstreams })
    }
    for (const page of this.options.pages()) {
      if (page.owner) await add(page.owner, 1)
      if (page.holder?.session) await add(page.holder.session)
    }
    for (const session of this.book.ids()) await add(session)
    for (const record of this.requests.all()) await add(record.to)
    // Each session's last call is the latest of its own and its subagents' (the book keys them).
    const seen = new Map<string, string | null>()
    for (const session of this.book.ids()) {
      const root = await this.rootOf(session)
      const at = this.book.lastSeen(session)
      if (at && (seen.get(root) ?? "") < at) seen.set(root, at)
    }
    return this.book.list(
      [...candidates].map(([id, c]) => ({
        id,
        workstreams: c.workstreams,
        lastSeen: seen.get(id) ?? null,
      })),
    )
  }

  // The main chat a session belongs to, as the picker would list it, or undefined.
  async knownSession(id: string): Promise<KnownSession | undefined> {
    const known = await this.known()
    const root = await this.rootOf(id)
    return known.find((s) => s.id === root)
  }

  async submit(input: Record<string, unknown>): Promise<RequestRecord> {
    if (typeof input.to !== "string" || !input.to) throw new HubError("choose a session to send to")
    if (typeof input.text !== "string") throw new HubError("write a message first")
    const id = typeof input.id === "string" ? input.id : undefined
    const known = id === undefined ? undefined : this.requests.repeat(id)
    if (known) return known
    const subject = typeof input.subject === "string" ? input.subject : ""
    let images: string[]
    try {
      images = imageList(input.images)
    } catch (error) {
      throw new HubError((error as Error).message)
    }
    const missing = images.find((name) => !this.uploadPath(name))
    if (missing) throw new HubError(`image "${missing}" was not uploaded; attach it again`)
    await this.reachable(input.to)
    // Asked again: a repeat may have been stored, or taken back, while that was looked up.
    const stored = id === undefined ? undefined : this.requests.repeat(id)
    if (stored) return stored
    return this.requests.submit({ id, to: input.to, text: input.text, subject, images })
  }

  // A picture uploaded for a request: there is no workstream to hold it yet, so it waits here.
  putUpload(name: string, base64: string): string {
    return storeUpload(join(this.options.root, "_uploads"), name, base64)
  }

  uploadPath(name: string): string | undefined {
    if (!IMAGE_NAME.test(name)) return undefined
    const path = join(this.options.root, "_uploads", name)
    return existsSync(path) ? path : undefined
  }

  undo(id: string): void {
    this.requests.undo(id)
  }

  async retry(id: string, to?: unknown): Promise<void> {
    if (to !== undefined && (typeof to !== "string" || !to)) throw new HubError("choose a session")
    if (typeof to === "string") await this.reachable(to)
    this.requests.retry(id, to as string | undefined)
  }

  // A session the picker lists and that has not ended.
  private async reachable(session: string): Promise<void> {
    const found = (await this.known()).find((s) => s.id === session)
    if (!found) throw new HubError("the hub does not know that session; choose one from the list")
    if (found.status === "gone") {
      throw new HubError(`"${found.title}" has ended; choose another session`, 409)
    }
  }

  // The requests Home shows a card for: not yet started, not withdrawn.
  async views(): Promise<RequestView[]> {
    const open = this.requests
      .all()
      .filter((r) => ["held", "waiting", "undelivered"].includes(r.state))
    return Promise.all(
      open.map(async (r) => {
        const probe = await this.book.info(r.to)
        return {
          id: r.id,
          at: r.at,
          state: r.state,
          holdUntil: r.holdUntil,
          to: r.to,
          toTitle: probe.title || `session ${r.to.slice(-6)}`,
          toStatus: probe.status,
          subject: r.subject,
          text: r.text,
          images: r.images ?? [],
          sentAt: r.sentAt ?? null,
          reason: r.wake && !r.wake.delivered ? (r.wake.reason ?? null) : null,
        }
      }),
    )
  }

  check(id: string): void {
    this.requests.check(id)
  }

  start(id: string, workstream: string): void {
    this.requests.start(id, workstream)
  }

  flushHeld(): Promise<void> {
    return this.requests.flushHeld()
  }
}
