// Putting a workstream away: the user's Snooze (until a time or the agent's reply; a new question
// ends either) and Archive (until restored, or until the agent writes). Both only change the page record.
// The Hub calls the hooks `agentWrote`, `replied` and `newQuestions`; the viewer calls `act`.
import { UNTIL_REPLY } from "@status-hub/contract"
import { HubError, notFound } from "@status-hub/rules"
import type { Page, Store } from "../store/store.ts"

// How long after the user archives the agent is told: the 6 s Undo window and one spare second.
export const TELL_MS = 7000
// The longest delay a timer takes; a later snooze is re-armed.
const MAX_DELAY = 2 ** 31 - 1

export const SHELF_ACTIONS = ["snooze", "archive", "end", "restore", "undo"] as const

type Before = Pick<Page, "snoozed" | "archived" | "back" | "kept">

export type ShelfDeps = {
  store: Store
  now: () => Date
  tellMs: number
  // The keys of the questions open on a page now.
  openQuestions: (page: Page) => string[]
  // Tells the agent's session something, without a batch.
  tell: (page: Page, text: string) => Promise<void>
  // `quiet`: the user or the clock moved it, so no push.
  changed: (id: string, quiet: boolean) => void
}

export class Shelf {
  // What each workstream was before the user's last action, for Undo.
  private readonly before = new Map<string, Before>()
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(private readonly deps: ShelfDeps) {}

  // Arms the timers of everything already shelved. A snooze or a notice that came due while the
  // hub was stopped happens now.
  start(): void {
    for (const id of this.deps.store.listIds()) {
      try {
        this.arm(id)
      } catch (error) {
        console.error(`status-hub: could not start ${id}: ${(error as Error).message}`)
      }
    }
  }

  close(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  // One action of the user's, from the viewer.
  act(id: string, action: string, until?: unknown): void {
    if (!this.deps.store.has(id)) throw notFound(`workstream "${id}"`)
    const page = this.deps.store.readPage(id)
    if (action === "undo") {
      this.undo(page)
      return
    }
    const before = beforeOf(page)
    if (action === "snooze") this.snooze(page, until)
    else if (action === "archive") this.archive(page)
    else if (action === "end") {
      if (!page.snoozed) throw new HubError(`${id} is not snoozed`, 409)
      page.snoozed = undefined
      page.snoozeEnded = this.deps.now().toISOString()
    } else if (action === "restore") {
      if (!page.archived) throw new HubError(`${id} is not archived`, 409)
      page.archived = undefined
      page.kept = true
    } else throw new HubError(`action must be one of ${SHELF_ACTIONS.join(", ")}`)
    this.before.set(id, before)
    this.save(page)
  }

  // Tidying put it away: silently, and the agent is not told. `undoable` when the user's own act
  // caused it; its Undo also keeps it from being tidied again until the agent writes.
  autoArchive(id: string, reason: string, undoable: boolean): void {
    const page = this.deps.store.readPage(id)
    if (undoable) this.before.set(id, { ...beforeOf(page), kept: true })
    page.archived = { at: this.deps.now().toISOString(), reason, by: "hub" }
    page.back = undefined
    this.save(page)
  }

  // The agent wrote to the page: an archived workstream comes back, and one the user kept may be
  // tidied again. Changes `page`; the caller writes it. True when something changed.
  agentWrote(page: Page): boolean {
    const kept = page.kept === true
    page.kept = undefined
    if (!page.archived) return kept
    page.archived = undefined
    page.back = { at: this.deps.now().toISOString(), from: "archive", why: "agent" }
    this.before.delete(page.id)
    this.disarm(page.id)
    return true
  }

  // The agent replied to the user: a snooze with no time ends. Changes `page`; the caller writes
  // it. True when it ended one.
  replied(page: Page): boolean {
    if (!page.snoozed || page.snoozed.until) return false
    page.snoozed = undefined
    page.back = { at: this.deps.now().toISOString(), from: "snooze", why: "reply" }
    this.before.delete(page.id)
    return true
  }

  // A block write is done: a question that was not open when the user snoozed ends the snooze.
  // Writes the page itself. True when it ended one.
  newQuestions(id: string): boolean {
    const page = this.deps.store.readPage(id)
    if (!page.snoozed) return false
    const known = new Set(page.snoozed.open)
    if (this.deps.openQuestions(page).every((key) => known.has(key))) return false
    page.snoozed = undefined
    page.back = { at: this.deps.now().toISOString(), from: "snooze", why: "question" }
    this.before.delete(id)
    this.deps.store.writePage(page)
    this.disarm(id)
    return true
  }

  private snooze(page: Page, until: unknown): void {
    const forReply = until === UNTIL_REPLY
    const at = typeof until === "string" ? Date.parse(until) : Number.NaN
    const now = this.deps.now()
    if (!forReply && !(at > now.getTime())) {
      throw new HubError(`until must be "${UNTIL_REPLY}" or a time later than now`)
    }
    page.snoozed = {
      at: now.toISOString(),
      ...(forReply ? {} : { until: new Date(at).toISOString() }),
      open: this.deps.openQuestions(page),
    }
    page.archived = undefined
    page.back = undefined
  }

  private archive(page: Page): void {
    if (page.archived) throw new HubError(`${page.id} is already archived`, 409)
    const now = this.deps.now().getTime()
    page.archived = {
      at: new Date(now).toISOString(),
      reason: "archived by the user",
      by: "user",
      tell: new Date(now + this.deps.tellMs).toISOString(),
    }
    page.snoozed = undefined
    page.back = undefined
  }

  private undo(page: Page): void {
    const before = this.before.get(page.id)
    if (!before) throw new HubError("there is nothing left to undo", 409)
    this.before.delete(page.id)
    Object.assign(page, before)
    this.save(page)
  }

  private save(page: Page): void {
    this.deps.store.writePage(page)
    this.arm(page.id)
    this.deps.changed(page.id, true)
  }

  // A deleted workstream takes its timer and its Undo with it.
  forget(id: string): void {
    this.disarm(id)
    this.before.delete(id)
  }

  private disarm(id: string): void {
    clearTimeout(this.timers.get(id))
    this.timers.delete(id)
  }

  // Does what is due for one workstream, and sets a timer for what is not.
  private arm(id: string): void {
    this.disarm(id)
    if (!this.deps.store.has(id)) return
    const page = this.deps.store.readPage(id)
    const tell = page.archived?.tell
    const due = tell ?? page.snoozed?.until
    if (!due) return
    const wait = Date.parse(due) - this.deps.now().getTime()
    if (wait > 0) {
      const timer = setTimeout(() => this.arm(id), Math.min(wait, MAX_DELAY))
      timer.unref?.()
      this.timers.set(id, timer)
      return
    }
    if (tell && page.archived) {
      // Cleared before the wake, so it is said at most once.
      page.archived = { ...page.archived, tell: undefined }
      this.deps.store.writePage(page)
      void this.deps.tell(page, archivedNotice(page, this.deps.openQuestions(page).length))
    } else {
      page.snoozed = undefined
      page.back = { at: due, from: "snooze", why: "time" }
      this.deps.store.writePage(page)
      this.deps.changed(id, true)
    }
  }
}

const beforeOf = ({ snoozed, archived, back, kept }: Page): Before => ({
  snoozed,
  archived,
  back,
  kept,
})

// The message asks for silence: any reply written on the page would bring the workstream back.
export function archivedNotice(page: Pick<Page, "id" | "title">, open: number): string {
  const left =
    open === 0 ? "" : ` ${open} ${open === 1 ? "question was" : "questions were"} left unanswered.`
  return [
    `Threadwrangler: the user archived "${page.title}" (workstream ${page.id}).${left}`,
    "Stop work on it. Do not write to this workstream to confirm: any write returns it to the",
    "user's Home. Write again only if something needs the user.",
  ].join(" ")
}
