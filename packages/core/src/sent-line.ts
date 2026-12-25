// The words for a send the agent has not answered.
import type { SentSummary } from "@threadwrangler/contract"
import { idleLine } from "./nudge.ts"

const MINUTE = 60_000

// How long the agent has had the send, in words: "for 12 min", or "no reply in 14 h" after an hour.
export function agentWords(since: string, now: number): string {
  const minutes = Math.max(1, Math.floor((now - Date.parse(since)) / MINUTE))
  if (minutes < 60) return `with the agent for ${minutes} min`
  return `no reply in ${Math.floor(minutes / 60)} h`
}

export function items(n: number): string {
  return n === 1 ? "1 item" : `${n} items`
}

// Home's line for a thread whose send is pending.
export function sentLine(summary: SentSummary, now: number): string {
  // A send with no items says nothing was sent: it is only a quiet thread.
  if (summary.items === 0) return idleLine(summary.since, now)
  if (summary.phase === "hold") return `Sent ${items(summary.items)}`
  if (summary.unread) return `Not read · ${items(summary.items)} kept`
  if (summary.phase === "failed") return `Not delivered · ${items(summary.items)} kept`
  return `Sent ${items(summary.items)} · ${agentWords(summary.since, now)}`
}
