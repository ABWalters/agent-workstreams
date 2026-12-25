// How a nudge batch reads to the viewer: its outcome, and when the user may nudge again.
import type { Batch, NudgeView } from "@threadwrangler/contract"

// The reason a batch waits when no agent subscribed (see hub.ts NO_LISTENER).
export function nudgeViewOf(b: Batch, cooldownMs: number, noListener: string): NudgeView {
  const delivered = b.state === "sent"
  const reason = b.wake?.reason ?? null
  return {
    id: b.id,
    at: b.at,
    ...(b.nudge?.auto ? { auto: true as const } : {}),
    state: delivered ? "delivered" : reason === noListener ? "no_listener" : "failed",
    idleMinutes: b.nudge?.idleMinutes ?? 0,
    reason: delivered ? null : reason,
    retryAt: delivered ? new Date(Date.parse(b.at) + cooldownMs).toISOString() : null,
  }
}

// The nudges among a thread's batches, oldest first. A nudge still being delivered is left out.
export function nudgesOf(batches: Batch[], cooldownMs: number, noListener: string): NudgeView[] {
  return batches
    .filter((b) => b.nudge && (b.state === "sent" || b.state === "undelivered"))
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((b) => nudgeViewOf(b, cooldownMs, noListener))
}
