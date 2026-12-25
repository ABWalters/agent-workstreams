// A reply that was delivered and that no agent has read. Only a delivery to a subscription counts:
// a woken session was given the words in its turn.
import type { Batch } from "@threadwrangler/contract"

export const UNREAD_MS = 5 * 60_000

// What is left before the reply counts as unread, 0 or less once it does; null when it cannot.
export function unreadIn(batch: Batch, now: Date): number | null {
  const { nudge, state, wake, sentAt, pickedAt, ackedAt } = batch
  if (nudge || state !== "sent" || wake?.via !== "event" || pickedAt || ackedAt) return null
  return sentAt ? Date.parse(sentAt) + UNREAD_MS - now.getTime() : null
}

export function isUnread(batch: Batch, now: Date): boolean {
  const left = unreadIn(batch, now)
  return left !== null && left <= 0
}
