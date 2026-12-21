// When a workstream counts as stale, and what a nudge says. Pure, so the hub, Home and the tests
// read one rule. The two numbers below are the only knobs (the hub options override them).
import type { Batch, Stale, Turn, WorkstreamState } from "../shared/types.ts"

// No agent write for this long, while the agent owns the turn, makes a workstream stale.
export const STALE_MINUTES = 30
// One nudge per workstream per this long. A failed nudge does not count: retry at once.
export const NUDGE_COOLDOWN_MINUTES = 10

const MINUTE = 60_000

export type StaleInput = {
  state: WorkstreamState
  archived: boolean
  turn: Turn
  // The newest agent write: a block, a state change, a note, a resolution or the finish.
  lastAgentWrite: string
  // The sends the agent was woken for and has not written after.
  batches: Batch[]
  now: number
  thresholdMs: number
}

// Stale: not finished, not shelved, the agent's turn (active, "with agent", or a send with no
// reply), and nothing from the agent for the threshold. The clock starts at the later of the last
// agent write and the oldest send the agent has not answered; a send the agent has not been
// woken for yet (held or undelivered) starts nothing.
export function staleOf(input: StaleInput): Stale | null {
  if (input.state === "finished" || input.state === "blocked" || input.archived) return null
  if (input.turn.turn !== "agent") return null
  const unanswered = input.batches
    .filter((b) => !b.nudge && b.state === "sent" && !b.ackedAt)
    .map((b) => b.sentAt ?? b.at)
    .sort()
  const since = [input.lastAgentWrite, unanswered[0]]
    .filter((t) => t !== undefined)
    .sort()
    .at(-1)
  if (since === undefined) return null
  const age = input.now - Date.parse(since)
  if (!(age >= input.thresholdMs)) return null
  return { since, minutes: Math.floor(age / MINUTE) }
}

// "12 min", "2 h", "1 d": how long, in the largest whole unit.
export function idleWords(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, minutes)} min`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`
  return `${Math.floor(minutes / (60 * 24))} d`
}

// What the agent is woken with. Short and imperative; it names the workstream and the idle time and
// offers exactly four ways to answer, so the agent does one of them and does not invent work.
export function nudgeText(title: string, id: string, idleMinutes: number): string {
  return [
    `Workstreams nudge: "${title}" (${id}) has had no update from you for ${idleWords(idleMinutes)}. The user asks where it stands.`,
    "Do exactly one:",
    "1. The work is done: call finish_workstream with a one-line summary.",
    "2. The user must act: put an ActionRequired block on the page.",
    "3. You are blocked or need an answer: put an Ask or Decision block on the page.",
    "4. You are still working: call notify (or set_state) with one honest line of status.",
    `Do not invent work. If you cannot continue it, say so with notify. Page: get_page("${id}").`,
  ].join("\n")
}
