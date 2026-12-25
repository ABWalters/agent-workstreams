// The one queue that moving between threads reads: what waits on you, then the finished threads you
// have not read, each in Home's order and honouring the session filter. A pass is one walk through it
// from Home: a finished thread leaves the queue once read, and Previous still leads back to it.
import { type HomeEntry, needsYou } from "@threadwrangler/contract"
import type { StoragePort } from "./ports.ts"
import { entryKey } from "./servers.ts"
import { filterEntries } from "./session-filter.ts"

export type Neighbours = { previous: string | null; next: string | null }

// With several servers the entries say which, and pages are named by server and id.
type Entry = HomeEntry & { server?: string }

// The order Home lists threads in: the last write, or when it came back.
export const rank = ({ thread: w }: HomeEntry) =>
  w.back && w.back.at > w.updatedAt ? w.back.at : w.updatedAt

const finished = (e: Entry) => e.thread.state === "finished"
const away = (e: Entry) => !!(e.thread.archived || e.thread.snoozed)
const waiting = (e: Entry) => !away(e) && !finished(e) && needsYou(e)
const unread = (e: Entry) =>
  !away(e) && finished(e) && (!e.changes.opened || e.changes.fresh + e.changes.updated > 0)
const queued = (e: Entry) => waiting(e) || unread(e)

// The queue in order; `also` keeps read finished threads in their places.
export function queueOrder<T extends Entry>(
  entries: T[],
  sessions: string[],
  also: (key: string) => boolean = () => false,
): T[] {
  const list = filterEntries(entries, sessions)
  const done = list
    .filter((e) => finished(e) && (unread(e) || also(entryKey(e))))
    .sort((a, b) => rank(b).localeCompare(rank(a)))
  return [...list.filter(waiting), ...done]
}

const KEY = "queue-pass"

// `storage` keeps the pass where each thread is a page load of its own.
export function createQueue(storage?: StoragePort) {
  let visited = new Set<string>()
  // Where each page stood, so that answering it does not lose your place.
  let places = new Map<string, number>()
  try {
    const kept = JSON.parse(storage?.get(KEY) ?? "null") as {
      visited: string[]
      places: [string, number][]
    } | null
    if (kept) {
      visited = new Set(kept.visited)
      places = new Map(kept.places)
    }
  } catch {}
  const keep = () =>
    storage?.set(KEY, JSON.stringify({ visited: [...visited], places: [...places] }))

  return {
    // Previous and next around the page shown. While anything is queued it wraps at the ends.
    // `entries` hold the away lists too: a finished thread is archived once read and left.
    around(current: string, entries: Entry[], sessions: string[]): Neighbours {
      if (!current) return { previous: null, next: null }
      visited.add(current)
      const line = queueOrder(entries, sessions, (key) => visited.has(key))
      const keys = line.map(entryKey)
      const found = keys.indexOf(current)
      if (found >= 0) places.set(current, found)
      keep()
      // Never in the queue: it stands before what waits further down Home.
      const order = entries.map(entryKey)
      const spot = order.indexOf(current)
      const before = () =>
        line.filter((e) => waiting(e) && order.indexOf(entryKey(e)) < spot).length
      const at = found >= 0 ? found : Math.min(places.get(current) ?? before(), line.length)
      const after = found >= 0 ? at + 1 : at
      const open = line.filter(queued).map(entryKey)
      const rest = [...keys.slice(after), ...keys.slice(0, at)].filter((k) => k !== current)
      const last = open.some((k) => k !== current) ? rest.at(-1) : undefined
      return {
        previous: keys[at - 1] ?? last ?? null,
        // With nothing left to read, forward still retraces the pass.
        next: rest.find((k) => open.includes(k)) ?? keys[after] ?? null,
      }
    },
    // Home is shown: the next pass starts afresh.
    end() {
      visited.clear()
      places.clear()
      keep()
    },
  }
}

export type Queue = ReturnType<typeof createQueue>

export const threadHref = (id: string) => `/thread/${encodeURIComponent(id)}`
