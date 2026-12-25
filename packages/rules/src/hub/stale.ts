// When a thread counts as stale, and what a nudge says. Pure, so the hub, Home and the tests
// read one rule. The two numbers below are the only knobs (the hub options override them).
import {
  type Batch,
  idleWords,
  type Stale,
  type ThreadState,
  type Turn,
} from "@threadwrangler/contract"
import { guide } from "@threadwrangler/guidance"

// No agent write for this long, while the agent owns the turn, makes a thread stale.
export const STALE_MINUTES = 30
// One nudge per thread per this long. A failed nudge does not count: retry at once.
export const NUDGE_COOLDOWN_MINUTES = 10

const MINUTE = 60_000

export type StaleInput = {
  state: ThreadState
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

// What the agent is woken with. Short and imperative; it names the thread and the idle time and
// offers exactly four ways to answer, so the agent does one of them and does not invent work.
export function nudgeText(title: string, id: string, idleMinutes: number, auto = false): string {
  const nudge = guide("hints/nudge")
  return nudge.section("Text", {
    title,
    id,
    idle: idleWords(idleMinutes),
    lead: nudge.item("Lead", auto ? "Auto" : "Asked"),
  })
}
