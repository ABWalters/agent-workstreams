// What one `answers` subscription is told, as a pure read of a thread's batches. The cursor is
// a batch number. A batch is visible to a subscription only once its hold is over (its state has
// left "held"), only when it was routed to that subscription, and only until the agent has read it
// with get_responses. An undone batch is never visible. The payload carries ids and a count, never
// the answers: the agent reads those with get_responses.
import type { Batch } from "@threadwrangler/contract"
import { guide } from "@threadwrangler/guidance"

export type AnswersEvent = {
  eventId: string
  timestamp: string
  // A nudge has count 0, kind "nudge" and the text to act on. An answers event has neither,
  // except text to say the reply reopened the thread.
  data: { thread: string; batch: number; count: number; kind?: "nudge"; text?: string }
}

export type AnswersRead = { events: AnswersEvent[]; cursor: string; hasMore: boolean }

export type AnswersQuery = {
  thread: string
  // The subscription's session id, or "" when it named none.
  listener: string
  cursor: string | null
  maxEvents?: number
  // The client wants no event older than this many ms.
  maxAgeMs?: number
  now: Date
}

// Not decided yet: still in its hold, or waiting for any listener. Nothing after it is read, so
// events keep their batch order.
// A nudge that was not delivered is decided: it is shown to the user, never retried.
const undecided = (b: Batch) =>
  b.state === "held" || (b.state === "undelivered" && b.nudge === undefined)

const forListener = (b: Batch, listener: string) =>
  b.state === "sent" && b.listener === listener && !b.pickedAt

export function readAnswers(batches: Batch[], q: AnswersQuery): AnswersRead {
  const ordered = [...batches].sort((a, b) => a.seq - b.seq)
  const head = ordered.at(-1)?.seq ?? 0
  const from = q.cursor === null ? Number.NaN : Number(q.cursor)
  if (!Number.isInteger(from) || from < 0) {
    // A new subscription starts from now, except that it still hears of the batches that are
    // waiting for it: the cursor sits just before the first of them.
    const first = ordered.find(
      (b) =>
        b.state !== "undone" &&
        !b.nudge &&
        !b.pickedAt &&
        (undecided(b) || forListener(b, q.listener)),
    )
    return { events: [], cursor: String(first ? first.seq - 1 : head), hasMore: false }
  }

  const mine: Batch[] = []
  let cursor = from
  for (const b of ordered) {
    if (b.seq <= from) continue
    if (undecided(b)) break
    cursor = b.seq
    if (forListener(b, q.listener)) mine.push(b)
  }

  const limit = q.maxEvents ?? mine.length
  const page = mine.slice(0, limit)
  const hasMore = mine.length > page.length
  if (hasMore) cursor = page.at(-1)?.seq ?? from
  return { events: withFreshStale(page, q), cursor: String(cursor), hasMore }
}

// An event older than maxAgeMs would be dropped by the client, so those batches are folded into
// one fresh "answers pending" event that names the newest of them and counts all their items.
function withFreshStale(all: Batch[], q: AnswersQuery): AnswersEvent[] {
  if (q.maxAgeMs === undefined) return all.map((b) => eventOf(b))
  const oldest = q.now.getTime() - q.maxAgeMs
  // An old nudge is dropped: it would report an idle time that is no longer true.
  const page = all.filter((b) => !b.nudge || Date.parse(b.holdUntil) >= oldest)
  const events = page.map((b) => eventOf(b))
  const stale = page.filter((b) => !b.nudge && Date.parse(b.holdUntil) < oldest)
  if (stale.length === 0) return events
  const last = stale.at(-1) as Batch
  const pending: AnswersEvent = {
    eventId: `${q.thread}:pending:${last.seq}`,
    timestamp: q.now.toISOString(),
    data: {
      thread: q.thread,
      batch: last.seq,
      count: stale.reduce((n, b) => n + b.items, 0),
    },
  }
  return [pending, ...page.filter((b) => !stale.includes(b)).map((b) => eventOf(b))]
}

function eventOf(b: Batch): AnswersEvent {
  if (b.nudge) {
    return {
      eventId: `${b.thread}:${b.seq}`,
      timestamp: b.holdUntil,
      data: { thread: b.thread, batch: b.seq, count: 0, kind: "nudge", text: b.prompt },
    }
  }
  return {
    eventId: `${b.thread}:${b.seq}`,
    timestamp: b.holdUntil,
    data: {
      thread: b.thread,
      batch: b.seq,
      count: b.items,
      ...(b.responses.some((r) => r.reopened)
        ? { text: guide("hints/wake").section("Reopened") }
        : {}),
    },
  }
}
