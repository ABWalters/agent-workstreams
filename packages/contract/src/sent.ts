// The Sent card's reading of a thread's sends. A pure function of the batch records, so the
// page, Home and the tests all agree. A send stays on the card until the agent first writes after
// it (`ackedAt`); after that only the newest acknowledged send remains, as the one-line receipt.
import type { SentSend, SentSummary } from "./types.ts"

export type SentPhase = "hold" | "waiting" | "failed" | "receipt"

// A held send wins (Undo is open), then a failed one, then any send the agent has not answered.
// Null when there is nothing to show.
export function sentPhase(sends: SentSend[]): SentPhase | null {
  const pending = sends.filter((s) => !s.ackedAt)
  if (pending.some((s) => s.state === "held")) return "hold"
  if (pending.some((s) => s.state === "undelivered" || s.unread)) return "failed"
  if (pending.length > 0) return "waiting"
  return sends.some((s) => s.ackedAt) ? "receipt" : null
}

// What "failed" is about: true when everything did arrive and no agent has read some of it.
export function onlyUnread(sends: SentSend[]): boolean {
  const pending = sends.filter((s) => !s.ackedAt)
  return pending.some((s) => s.unread) && !pending.some((s) => s.state === "undelivered")
}

// True when every send that was not delivered waits for an agent to subscribe. The hub sends it then
// by itself, so there is nothing to retry.
export function onlyNoListener(sends: SentSend[]): boolean {
  const pending = sends.filter((s) => !s.ackedAt)
  const failed = pending.filter((s) => s.state === "undelivered")
  return failed.length > 0 && failed.every((s) => s.noListener) && !pending.some((s) => s.unread)
}

// You replied and the agent has not written since: held (Undo is open) or delivered and waiting.
export function replied(sends: SentSend[]): boolean {
  const phase = sentPhase(sends)
  return phase === "hold" || phase === "waiting"
}

// The items of every pending send: what the card lists and the header counts.
export function pendingSends(sends: SentSend[]): SentSend[] {
  return sends.filter((s) => !s.ackedAt).sort((a, b) => a.at.localeCompare(b.at))
}

// The Home line's summary of the pending sends, or null when none are pending.
export function sentSummary(sends: SentSend[]): SentSummary | null {
  const phase = sentPhase(sends)
  if (phase !== "hold" && phase !== "waiting" && phase !== "failed") return null
  const pending = pendingSends(sends)
  const first = pending[0]
  if (!first) return null
  const left = pending.flatMap((s) => (s.unreadIn === undefined ? [] : [s.unreadIn]))
  return {
    phase,
    ...(onlyUnread(sends) ? { unread: true } : {}),
    ...(left.length > 0 ? { unreadIn: Math.min(...left) } : {}),
    items: pending.reduce((n, s) => n + s.items.length, 0),
    since: first.sentAt ?? first.at,
  }
}
