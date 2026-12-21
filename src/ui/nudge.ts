// The Nudge button's words and its call to the hub. Pure where it can be, so the tests read the
// states without rendering.

import { idleWords } from "../hub/stale.ts"
import { newBatchId } from "../shared/batch-id.ts"
import type { NudgeView, Stale } from "../shared/types.ts"
import { clock } from "./sent.ts"

// How often Home and a page read again so a quiet workstream gains its Nudge button on time.
export const STALE_RECHECK_MS = 2 * 60_000

// How long a failed nudge's note stays on the button before it offers the plain Nudge again.
export const FAILURE_NOTICE_MS = 10 * 60_000

export type NudgeButtonState = {
  label: string
  // Disabled while a nudge is cooling down, or while the call is out.
  disabled: boolean
  tone: "idle" | "done" | "problem"
}

// What the button says now. `stale` is the hub's reading of the workstream, `nudge` the last nudge.
export function nudgeButton(
  stale: Stale,
  nudge: NudgeView | null,
  now: number,
  busy = false,
): NudgeButtonState {
  if (busy) return { label: "Nudging…", disabled: true, tone: "idle" }
  if (nudge?.state === "delivered" && nudge.retryAt && Date.parse(nudge.retryAt) > now) {
    return { label: `Nudged ${clock(nudge.at)}`, disabled: true, tone: "done" }
  }
  if (nudge && nudge.state !== "delivered" && now - Date.parse(nudge.at) < FAILURE_NOTICE_MS) {
    const why = nudge.state === "no_listener" ? "No agent listening" : "No session to wake"
    return { label: `${why} · Try again`, disabled: false, tone: "problem" }
  }
  return {
    label: `Idle ${idleWords(idleMinutes(stale, now))} · Nudge`,
    disabled: false,
    tone: "idle",
  }
}

// Minutes idle as of `now`: Home is read some time before it is shown.
export function idleMinutes(stale: Stale, now: number): number {
  return Math.max(stale.minutes, Math.floor((now - Date.parse(stale.since)) / 60_000))
}

// Home's plain line for a send that holds no items: the agent has been quiet this long.
export function idleLine(since: string, now: number): string {
  return `Idle ${idleWords(Math.max(1, Math.floor((now - Date.parse(since)) / 60_000)))}`
}

// One request id per tap, kept for each workstream. A tap whose answer was lost reuses its id, so
// the hub nudges once; another workstream's tap never shares it.
const pending = new Map<string, string>()

export class NudgeRefused extends Error {}

export async function postNudge(workstream: string): Promise<NudgeView> {
  const id = pending.get(workstream) ?? newBatchId()
  pending.set(workstream, id)
  const res = await fetch(`/api/w/${encodeURIComponent(workstream)}/nudges`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id }),
  }).catch(() => {
    throw new Error("The nudge did not reach the hub. Tap again; it is sent once.")
  })
  const data = (await res.json().catch(() => ({}))) as Partial<NudgeView> & { error?: string }
  // Any answer from the hub settles the request: the next tap is a new one.
  pending.delete(workstream)
  if (!res.ok) throw new NudgeRefused(data.error ?? `HTTP ${res.status}`)
  return data as NudgeView
}
