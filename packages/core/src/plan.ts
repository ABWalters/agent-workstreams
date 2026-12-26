// A thread's milestones as every client draws them: one mark for each, a count, and the rows of the
// list. A count, never a percentage, because milestones are not equal in size.
import { idleWords, type Stale, type Thread } from "@threadwrangler/contract"
import { dayWords } from "./status-line.ts"

// Under way reads as "now", as "quiet" once the thread is stale, and as "you" while it waits on
// the user.
export type PlanMark = "reached" | "now" | "quiet" | "you" | "ahead"

export type PlanRow = { text: string; mark: PlanMark; meta: string }

export type PlanView = {
  reached: number
  total: number
  // "2 of 6"
  count: string
  label: string
  marks: PlanMark[]
  rows: PlanRow[]
  // "2 added", once the list has grown.
  added: string | null
  // What a finished thread did not reach.
  leftOpen: string | null
}

// A list longer than this is abbreviated until asked for.
const WHOLE = 8
const AHEAD_SHOWN = 2

function elapsed(since: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(since)) / 60_000)
  return idleWords(minutes)
}

export function planView(
  thread: Pick<Thread, "milestones" | "state">,
  at: { stale: Stale | null; needs: boolean },
  now = Date.now(),
): PlanView | null {
  const milestones = thread.milestones ?? []
  if (milestones.length === 0) return null
  const finished = thread.state === "finished"
  const rows = milestones.map((m): PlanRow => {
    const { text } = m
    if (m.reached) {
      return { text, mark: "reached", meta: dayWords(new Date(m.reached), now).words }
    }
    // Finishing ticks nothing: what was under way is left open like the rest.
    if (!m.started || finished) return { text, mark: "ahead", meta: "" }
    if (at.stale) return { text, mark: "quiet", meta: "not confirmed" }
    return { text, mark: at.needs ? "you" : "now", meta: elapsed(m.started, now) }
  })
  const reached = rows.filter((r) => r.mark === "reached").length
  const total = rows.length
  const added = milestones.filter((m) => m.added).length
  const left = rows.filter((r) => r.mark !== "reached").map((r) => r.text)
  return {
    reached,
    total,
    count: `${reached} of ${total}`,
    label: `${reached} of ${total} milestones reached`,
    marks: rows.map((r) => r.mark),
    rows,
    added: added > 0 && !finished ? `${added} added` : null,
    leftOpen: finished && left.length > 0 ? `Left open: ${left.join(", ")}` : null,
  }
}

export type PlanLine = ({ kind: "row" } & PlanRow) | { kind: "more"; text: string }

// The list as shown. Unless `all`, a long one folds what is reached to one line and keeps what is
// under way and the next two ahead.
export function planLines(plan: PlanView, all: boolean): PlanLine[] {
  const row = (r: PlanRow) => ({ kind: "row" as const, ...r })
  if (all || plan.total <= WHOLE) return plan.rows.map(row)
  const ahead = plan.rows.filter((r) => r.mark === "ahead")
  const current = plan.rows.filter((r) => r.mark !== "ahead" && r.mark !== "reached")
  const hidden = ahead.length - AHEAD_SHOWN
  return [
    ...(plan.reached ? [{ kind: "more" as const, text: `Show the ${plan.reached} reached` }] : []),
    ...[...current, ...ahead.slice(0, AHEAD_SHOWN)].map(row),
    ...(hidden > 0 ? [{ kind: "more" as const, text: `${hidden} more ahead` }] : []),
  ]
}
