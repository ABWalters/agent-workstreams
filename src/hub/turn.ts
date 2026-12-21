// Whose turn a workstream is: the user's (needs you) or the agent's (with agent). Derived from the
// record, never set by the agent. Sending a batch hands the turn to the agent, even while Asks stay
// open. It comes back to the user only when the agent writes something that needs them: an open
// Ask, a wait or block state, or a batch whose wake failed.
import type { Batch, BlockRef, HubEvent, Turn, WorkstreamState } from "../shared/types.ts"

export function turnOf(pending: BlockRef[], events: HubEvent[], batches: Batch[]): Turn {
  const sentAt = batches
    .filter((b) => b.state === "sent")
    .map((b) => b.sentAt ?? b.holdUntil)
    .sort()
    .at(-1)
  const after = (at: string) => sentAt === undefined || at > sentAt
  const asking = pending.map((b) => latest(b.since, b.changed)).filter(after)
  const undelivered = batches
    .filter((b) => b.state === "undelivered")
    .map((b) => b.at)
    .filter(after)
  const waiting = events
    .filter((e) => e.type === "state" && (e.state === "waiting" || e.state === "blocked"))
    .map((e) => e.at)
    .filter(after)
  const moments = [...asking, ...undelivered, ...waiting].sort()
  if (moments.length === 0) return { turn: "agent", since: sentAt ?? null }
  return { turn: "you", since: moments.at(-1) ?? null }
}

function latest(...times: (string | undefined)[]): string {
  return (
    times
      .filter((t): t is string => t !== undefined)
      .sort()
      .at(-1) ?? ""
  )
}

// The one status a workstream shows, everywhere: the page header, Home cards and tabs, pills and the
// Today rail. It reads the stored state and the derived turn, so "Waiting on you" never shows while
// the turn is with the agent. Finished and blocked win over the turn.
export type DisplayKind = "finished" | "blocked" | "needs" | "agent" | "active"

export type Display = { kind: DisplayKind; label: string; since: string | null }

export function displayStatus(state: WorkstreamState, turn: Turn): Display {
  if (state === "finished") return { kind: "finished", label: "Finished", since: null }
  if (state === "blocked") return { kind: "blocked", label: "Blocked", since: null }
  if (turn.turn === "you") return { kind: "needs", label: "Waiting on you", since: turn.since }
  if (turn.turn === "agent") return { kind: "agent", label: "With agent", since: turn.since }
  return { kind: "active", label: "Active", since: null }
}
