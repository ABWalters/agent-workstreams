// The words of the Finished card: when the workstream finished and how long it took. Pure, so the
// tests read them without rendering. Times are local, as the rest of the viewer shows them.
import type { HubEvent, Workstream } from "@status-hub/contract"

// When the workstream finished: its last change to the finished state, else its last update.
export function finishedAt(workstream: Workstream, events: HubEvent[]): string {
  const states = events.filter(
    (e): e is Extract<HubEvent, { type: "state" }> => e.type === "state" && e.state === "finished",
  )
  return states.at(-1)?.at ?? workstream.updatedAt
}

// "under a minute", "12 min", "2 h 14 min", "3 d 4 h": the longest two units.
export function duration(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return "under a minute"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`
  const days = Math.floor(hours / 24)
  return hours % 24 === 0 ? `${days} d` : `${days} d ${hours % 24} h`
}

// "22:59", or "Mon 14 Dec, 22:59" when it was not today.
export function whenLabel(iso: string, now: Date): string {
  const at = new Date(iso)
  const time = at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  if (at.toDateString() === now.toDateString()) return time
  const day = at.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })
  return `${day}, ${time}`
}

// "22:59 · took 2 h 14 min". The duration is left out when the clock gives no sensible one.
export function finishedLine(createdAt: string, at: string, now: Date): string {
  const took = new Date(at).getTime() - new Date(createdAt).getTime()
  const when = whenLabel(at, now)
  return took > 0 ? `${when} · took ${duration(took)}` : when
}
