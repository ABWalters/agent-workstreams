// Whose turn a workstream is: the user's (needs you) or the agent's (with agent). Derived from the
// record, never set by the agent. Sending a batch hands the turn to the agent, even while Asks stay
// open. It comes back to the user only when the agent writes something that needs them: an open
// Ask, a wait or block state, or a batch whose wake failed.
import type { Batch, BlockRef, HubEvent, Turn } from "@status-hub/contract"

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
