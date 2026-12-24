// How often "needs you" may buzz: at most once in NEEDS_GAP_MS across all workstreams, and not
// while the app is in use. What waits meanwhile is told together, as a count.
export const NEEDS_GAP_MS = 30 * 60_000
export const ACTIVE_MS = 5 * 60_000

export type NeedsThrottle = { sentAt: number | null; activeAt: number | null }

export function needsDue(throttle: NeedsThrottle, now: number): boolean {
  const since = (at: number | null, gap: number) => at === null || now - at >= gap
  return since(throttle.sentAt, NEEDS_GAP_MS) && since(throttle.activeAt, ACTIVE_MS)
}
