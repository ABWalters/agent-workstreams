// The previous and next workstream in the queue: everything that needs you, in the order the Next
// action reads it (Home's, honouring the session filter). The ends are ends; it does not wrap.
import { type HomeEntry, needsYou } from "@status-hub/contract"
import { filterEntries } from "./session-filter.ts"

export type Neighbours = { previous: string | null; next: string | null }

// One per page shown: it remembers where the page stood, so answering it does not lose your place.
export function createQueuePlace(current: string) {
  let at: number | null = null
  return (entries: HomeEntry[], sessions: string[]): Neighbours => {
    const queue = filterEntries(entries, sessions)
      .filter(needsYou)
      .map((e) => e.workstream.id)
    const found = queue.indexOf(current)
    if (found >= 0) {
      at = found
      return { previous: queue[found - 1] ?? null, next: queue[found + 1] ?? null }
    }
    // It has left the queue: what followed it has moved up into its place.
    if (at !== null) {
      const here = Math.min(at, queue.length)
      return { previous: queue[here - 1] ?? null, next: queue[here] ?? null }
    }
    // It was not in the queue when opened: go by where it stands on Home.
    const order = entries.map((e) => e.workstream.id)
    const place = order.indexOf(current)
    return {
      previous: queue.filter((id) => order.indexOf(id) < place).at(-1) ?? null,
      next: queue.find((id) => order.indexOf(id) > place) ?? null,
    }
  }
}

export const workstreamHref = (id: string) => `/w/${encodeURIComponent(id)}`
