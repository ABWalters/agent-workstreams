// Whose turn a thread is: the user's (needs you) or the agent's (with agent). Derived from the
// record, never set by the agent. Sending a batch hands the turn to the agent until the agent
// writes back (`ackedAt`); meanwhile only what it wrote after the send needs the user. After
// that, every open Ask and the current wait or block state is the user's again. A batch whose
// wake failed needs the user until a later send.
import type { Batch, BlockRef, HubEvent, Turn } from "@threadwrangler/contract"

export function turnOf(pending: BlockRef[], events: HubEvent[], batches: Batch[]): Turn {
  // A held send counts too: the user has sent it, and Undo takes the record away.
  const sends = batches.filter((b) => b.state === "sent" || (b.state === "held" && !b.nudge))
  const sentAt = newest(sends.map((b) => (b.state === "held" ? b.at : (b.sentAt ?? b.holdUntil))))
  const after = (at: string) => sentAt === undefined || at > sentAt
  const owed = sends.some((b) => b.state === "held" || !b.ackedAt)
  const open = (at: string) => !owed || after(at)

  const asking = pending.map((b) => newest([b.since, b.changed]) ?? "").filter(open)
  const undelivered = batches
    .filter((b) => b.state === "undelivered")
    .map((b) => b.at)
    .filter(after)
  // Only the current state counts. A wait the user has since answered is over unless a question
  // is still open, and that question already counts.
  const state = events.filter((e) => e.type === "state").at(-1)
  const stated =
    (state?.state === "blocked" && open(state.at)) ||
    (state?.state === "waiting" && after(state.at))
      ? [state.at]
      : []

  const moved = newest([...asking, ...undelivered, ...stated])
  if (moved === undefined) return { turn: "agent", since: sentAt ?? null }
  // An old question came back to the user when the agent replied, not when it was asked.
  const replied = owed ? undefined : newest(sends.map((b) => b.ackedAt))
  return { turn: "you", since: newest([moved, replied]) ?? null }
}

function newest(times: (string | undefined)[]): string | undefined {
  return times
    .filter((t): t is string => t !== undefined)
    .sort()
    .at(-1)
}
