// The Sent card's reading of a workstream's sends. A pure function of the batch records, so the
// page, Home and the tests all agree. A send stays on the card until the agent first writes after
// it (`ackedAt`); after that only the newest acknowledged send remains, as the one-line receipt.
import type { SentSend, SentSummary } from "@status-hub/contract"

export type SentPhase = "hold" | "waiting" | "failed" | "receipt"

// A held send wins (Undo is open), then a failed one, then any send the agent has not answered.
// Null when there is nothing to show.
export function sentPhase(sends: SentSend[]): SentPhase | null {
  const pending = sends.filter((s) => !s.ackedAt)
  if (pending.some((s) => s.state === "held")) return "hold"
  if (pending.some((s) => s.state === "undelivered")) return "failed"
  if (pending.length > 0) return "waiting"
  return sends.some((s) => s.ackedAt) ? "receipt" : null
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
  return {
    phase,
    items: pending.reduce((n, s) => n + s.items.length, 0),
    since: first.sentAt ?? first.at,
  }
}
