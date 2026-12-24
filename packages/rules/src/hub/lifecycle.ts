// Housekeeping facts about a workstream, for the cleanup skill: ages, how long the user has been
// owed an answer, open comment threads and whether an agent is working on it now. Pure functions
// over what the hub already derives; the Hub methods that call them live in hub.ts.
import type { Holder, HubEvent, Thread, Turn, Workstream } from "@status-hub/contract"

const DAY_MS = 86_400_000

// "archived" is a filter value, not a stored state: an archived workstream keeps its own state.
export const LIST_STATES = ["active", "waiting", "blocked", "finished", "archived"] as const
export type ListState = (typeof LIST_STATES)[number]

export type ListFilter = {
  state?: ListState
  olderThanDays?: number
  waitingOnUser?: boolean
}

export type Inventory = {
  id: string
  title: string
  state: Workstream["state"]
  summary: string
  createdAt: string
  updatedAt: string
  // Whole days since the page, its state or its notes last changed.
  ageDays: number
  waitingOnUser: boolean
  // When the turn passed to the user, and for how many whole days. Null unless the user is owed.
  waitingSince: string | null
  waitingDays: number | null
  // The user's latest answer, tick or comment; null when they never wrote anything.
  lastUserActivityAt: string | null
  // Comment threads that are not resolved.
  openThreads: number
  // Unanswered Asks and ActionRequired items.
  needsYou: number
  owner: string | null
  holder: Holder | null
  // An agent called the hub about this workstream within the lease. Do not clean up while true.
  leaseActive: boolean
  archived: Workstream["archived"] | null
}

export type Facts = {
  workstream: Workstream
  turn: Turn
  waiting: boolean
  needsYou: number
  events: HubEvent[]
  threads: Thread[]
  holder: Holder | null
  now: Date
}

export function inventoryOf(f: Facts): Inventory {
  const w = f.workstream
  const waitingSince = f.waiting && f.turn.turn === "you" ? f.turn.since : null
  const responses = f.events.filter((e) => e.type === "response").map((e) => e.at)
  return {
    id: w.id,
    title: w.title,
    state: w.state,
    summary: w.summary,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
    ageDays: daysSince(w.updatedAt, f.now),
    waitingOnUser: f.waiting,
    waitingSince,
    waitingDays: waitingSince ? daysSince(waitingSince, f.now) : null,
    lastUserActivityAt: responses.sort().at(-1) ?? null,
    openThreads: f.threads.filter((t) => t.status !== "resolved").length,
    needsYou: f.needsYou,
    owner: w.owner,
    holder: f.holder,
    leaseActive: f.holder !== null && Date.parse(f.holder.until) > f.now.getTime(),
    archived: w.archived ?? null,
  }
}

export function matches(entry: Inventory, filter: ListFilter): boolean {
  if (filter.state === "archived") {
    if (!entry.archived) return false
  } else if (entry.archived) {
    return false
  } else if (filter.state && entry.state !== filter.state) {
    return false
  }
  if (filter.olderThanDays !== undefined && entry.ageDays < filter.olderThanDays) return false
  if (filter.waitingOnUser !== undefined && entry.waitingOnUser !== filter.waitingOnUser) {
    return false
  }
  return true
}

function daysSince(at: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / DAY_MS))
}
