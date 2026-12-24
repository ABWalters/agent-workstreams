// The hub's side of tidying: gathers each workstream's facts, asks the core rule what is due and
// does it. It keeps nothing in memory that matters: nudges are stored batches, and tidy.json holds
// when tidying first ran, so a restart changes nothing.
import { join } from "node:path"
import type { Batch, Settings } from "@status-hub/contract"
import {
  FINISHED_REASON,
  NUDGE_GAP_MS,
  quietState,
  SILENT_REASON,
  type TidyDue,
  type TidyFacts,
  tidyDue,
} from "@status-hub/core"
import { readJsonFile, writeJsonFile } from "../settings/file.ts"
import type { Page, Store } from "../store/store.ts"

const TICK_MS = 60_000
const BACKLOG_MS = 86_400_000

export type TidyPage = {
  page: Page
  batches: Batch[]
  // The agent's turn, and whether the user owes anything.
  withAgent: boolean
  waitingOnUser: boolean
  lastAgentWrite: string
  unread: boolean
}

export type TidyDeps = {
  store: Store
  now: () => Date
  rules: () => Settings
  look: (id: string) => TidyPage
  // Whether every session behind the page is known to have ended.
  sessionGone: (page: Page) => Promise<boolean>
  nudge: (id: string) => Promise<unknown>
  archive: (id: string, reason: string, undoable: boolean) => void
}

export class Tidy {
  private timer: ReturnType<typeof setInterval> | undefined
  private running = false

  constructor(private readonly deps: TidyDeps) {}

  start(): void {
    void this.run()
    this.timer = setInterval(() => void this.run(), TICK_MS)
    this.timer.unref?.()
  }

  close(): void {
    clearInterval(this.timer)
  }

  // The user left a page: a finished one they have read is archived now. True when it was.
  leave(id: string): boolean {
    if (!this.deps.rules().tidyRead) return false
    const found = this.deps.look(id)
    const { page } = found
    if (page.state !== "finished" || page.archived || page.snoozed || page.kept) return false
    if (found.waitingOnUser || found.unread) return false
    this.deps.archive(id, FINISHED_REASON, true)
    return true
  }

  // One pass over everything. At most one nudge leaves it, the most recently quiet first.
  async run(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      const now = this.deps.now().getTime()
      const started = this.startedAt(now)
      const due: { id: string; since: number }[] = []
      let lastAuto = 0
      for (const id of this.deps.store.listIds()) {
        try {
          const { action, found } = await this.judge(id, started)
          for (const x of found.batches) {
            if (x.nudge?.auto) lastAuto = Math.max(lastAuto, Date.parse(x.at))
          }
          if (action === "nudge") due.push({ id, since: sinceOf(found) })
          else if (action) {
            const reason = action === "archive-finished" ? FINISHED_REASON : SILENT_REASON
            this.deps.archive(id, reason, false)
          }
        } catch (error) {
          console.error(`status-hub: could not tidy ${id}: ${(error as Error).message}`)
        }
      }
      const next = due.sort((a, b) => b.since - a.since)[0]
      if (!next || now - lastAuto < NUDGE_GAP_MS) return
      if (quietState(this.deps.rules(), now).quiet) return
      // Asked again: the pass has awaited other workstreams since this one was judged.
      if ((await this.judge(next.id, started)).action !== "nudge") return
      await this.deps.nudge(next.id).catch((error) => {
        console.error(`status-hub: could not nudge ${next.id}: ${(error as Error).message}`)
      })
    } finally {
      this.running = false
    }
  }

  // What is due for one workstream. The session probe is awaited first and the facts read after it,
  // so nothing written or done meanwhile is missed: act on the result without awaiting.
  private async judge(id: string, started: number): Promise<{ action: TidyDue; found: TidyPage }> {
    let found = this.deps.look(id)
    let sessionGone = false
    // The session is asked about only when the answer could matter.
    if (!left(found.page) && !found.waitingOnUser && found.withAgent) {
      sessionGone = await this.deps.sessionGone(found.page)
      found = this.deps.look(id)
    }
    const { page } = found
    const since = sinceOf(found)
    const facts: TidyFacts = {
      finished: page.state === "finished",
      waitingOnUser: found.waitingOnUser,
      withAgent: found.withAgent,
      left: left(page),
      since,
      sessionGone,
      nudges: found.batches
        .filter((b) => b.nudge && Date.parse(b.at) >= since)
        .map((b) => ({ at: Date.parse(b.at), auto: b.nudge?.auto === true })),
      backlog: since < started - BACKLOG_MS,
    }
    return { action: tidyDue(facts, this.deps.rules(), this.deps.now().getTime()), found }
  }

  private startedAt(now: number): number {
    const path = join(this.deps.store.root, "tidy.json")
    const kept = readJsonFile<{ startedAt: number }>(path).startedAt
    if (typeof kept === "number") return kept
    writeJsonFile(path, { startedAt: now })
    return now
  }
}

const left = (page: Page) => Boolean(page.archived || page.snoozed || page.kept)

// The quiet spell began at the agent's last write, the oldest send it has not answered after that,
// or when the workstream came back to Home (from a snooze or archive, or the user ended a snooze
// by hand), whichever is latest.
function sinceOf({ page, batches, lastAgentWrite }: TidyPage): number {
  const unanswered = batches
    .filter((b) => !b.nudge && b.state === "sent" && !b.ackedAt)
    .map((b) => b.sentAt ?? b.at)
    .sort()[0]
  return Math.max(
    ...[lastAgentWrite, unanswered, page.back?.at, page.snoozeEnded].map((t) =>
      t ? Date.parse(t) : 0,
    ),
  )
}
