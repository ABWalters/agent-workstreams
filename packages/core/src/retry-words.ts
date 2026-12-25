// What a Retry button says while it tries, and what is said when nothing changed. Without these a
// retry that fails again looks like a button that does nothing.
import { clock } from "./clock.ts"

// `at` is when the last try ended, null before one.
export type Retrying = { busy: boolean; at: number | null }

export const retryLabel = (busy: boolean, label: string) => (busy ? "Trying…" : label)

// Shown only while the message is still stuck.
export function retryOutcome(
  retry: Retrying,
  stuck: "sent" | "delivered" | "read",
  error: string | null = null,
): string | null {
  if (retry.busy || retry.at === null) return null
  const when = `Tried at ${clock(new Date(retry.at).toISOString())}.`
  return `${when} Still not ${stuck}.${error ? ` ${error}` : ""}`
}
