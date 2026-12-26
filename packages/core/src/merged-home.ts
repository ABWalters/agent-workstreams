// Home over several servers: each is read by its own createHome, and this puts the readings
// together as one list, newest first. A server that cannot be reached shows what it showed last;
// a signed-out or outdated one shows nothing.
import type { HomeEntry, HomeResponse, RequestView, SessionSummary } from "@threadwrangler/contract"
import { deriveHome, type HomeTab, parseRoute } from "./home-model.ts"
import { nextThread } from "./next.ts"
import type { StoragePort } from "./ports.ts"
import { rank } from "./queue.ts"
import { narrowOf } from "./server-filter.ts"
import { entryKey } from "./servers.ts"
import { toggleSession } from "./session-filter.ts"
import { createStore } from "./store.ts"

export type ServerReading = {
  origin: string
  name: string
  signedIn: boolean
  read: HomeResponse | undefined
  offline: boolean
  readAt: number | null
}

export type ServerEntry = HomeEntry & { server: string }
export type ServerRequest = RequestView & { server: string }

export type ServerState = {
  origin: string
  name: string
  state: "loading" | "ok" | "offline" | "signedOut" | "outdated"
  readAt: number | null
  sessions: SessionSummary[]
  threads: number
  needsYou: number
}

// What is ticked: whole servers, and single sessions as `threadKey(server, session)`. A thread
// shows when either covers it; with nothing ticked, all do.
export type ServerFilter = { servers: string[]; sessions: string[] }

type Route = ReturnType<typeof parseRoute>

export function stateOf(r: ServerReading): ServerState["state"] {
  if (!r.signedIn) return "signedOut"
  // A server from before Snooze sends no away list: the app cannot use it.
  if (r.read && r.read.away === undefined) return "outdated"
  if (r.offline) return "offline"
  return r.read ? "ok" : "loading"
}

const hidden = (state: ServerState["state"]) => state === "signedOut" || state === "outdated"

export function deriveServers(readings: ServerReading[], filter: ServerFilter, route: Route) {
  const servers: ServerState[] = readings.map((r) => {
    const state = stateOf(r)
    const read = hidden(state) ? undefined : r.read
    return {
      origin: r.origin,
      name: r.name,
      state,
      readAt: r.readAt,
      sessions: read?.sessions ?? [],
      threads: read?.home.length ?? 0,
      needsYou: read?.sessions.reduce((n, s) => n + s.needsYouCount, 0) ?? 0,
    }
  })
  const usable = readings.filter((_, i) => !hidden(servers[i]?.state ?? "signedOut"))
  const by = narrowOf(
    servers.filter((s) => !hidden(s.state)),
    filter,
  )
  const covered = usable.filter((r) => by.covers(r.origin))
  const tag = <T extends object>(list: T[] | undefined, server: string) =>
    (list ?? []).map((item) => ({ ...item, server }))
  const entries = (of: (read: HomeResponse) => HomeEntry[] | undefined): ServerEntry[] =>
    usable
      .flatMap((r) => (r.read ? tag(of(r.read), r.origin) : []))
      .sort((a, b) => rank(b).localeCompare(rank(a)))
  const read: HomeResponse | undefined = usable.some((r) => r.read)
    ? {
        home: entries((x) => x.home),
        away: entries((x) => x.away),
        sessions: [],
        requests: usable.flatMap((r) => tag(r.read?.requests, r.origin)),
      }
    : undefined
  const times = covered.flatMap((r) => r.readAt ?? [])
  const link = {
    // Each server says for itself that it is offline; the whole list is only when all are.
    offline: covered.length > 0 && covered.every((r) => r.offline),
    readAt: times.length > 0 ? Math.max(...times) : null,
  }
  const home = deriveHome(read, [], route, link, null, by.narrow)
  const inState = (state: ServerState["state"]) => servers.filter((s) => s.state === state)
  return {
    ...home,
    all: home.all as ServerEntry[],
    away: home.away as ServerEntry[],
    fresh: home.fresh as ServerEntry[],
    shown: home.shown as ServerEntry[],
    finished: home.finished as ServerEntry[],
    moving: home.moving as ServerEntry[],
    snoozed: home.snoozed as ServerEntry[],
    archived: home.archived as ServerEntry[],
    requests: home.requests as ServerRequest[],
    servers,
    ...by.view,
    covers: by.covers,
    // A card says which server it is from only while more than one can show.
    named: covered.length > 1,
    down: inState("offline"),
    signedOut: inState("signedOut"),
    outdatedServers: inState("outdated"),
    // Only signed-out and outdated ones are left: there is nothing to wait for.
    loading: home.loading && usable.length > 0,
  }
}

export type ServersSnapshot = ReturnType<typeof deriveServers>

// What the queue is made from: the threads the filter shows, in Home's order. A thread on a
// server that cannot be reached is stepped over. The one on screen (`current`, a key) is always
// in, so a thread opened from a link outside the filter still has its place.
export function queueEntries(state: ServersSnapshot, current: string): ServerEntry[] {
  const down = new Set(state.down.map((s) => s.origin))
  return [...state.all, ...state.away].filter(
    (e) => entryKey(e) === current || (!down.has(e.server) && state.shows(e)),
  )
}

// The thread the composer offers once the one on screen is dealt with.
export const nextInQueue = (state: ServersSnapshot, current: string) =>
  nextThread(queueEntries(state, current), [], current)

// One server as this reads it: its Home controller and how it is called.
export type ServerSource = {
  origin: string
  name: string
  signedIn: boolean
  home: {
    getSnapshot(): { read: HomeResponse | undefined; offline: boolean; readAt: number | null }
    subscribe(listener: () => void): () => void
    refresh(): void
  }
}

const KEY = "queue-filter"

function saved(storage: StoragePort): ServerFilter {
  try {
    const value = JSON.parse(storage.get(KEY) ?? "null") as Partial<ServerFilter> | null
    const strings = (list: unknown) =>
      Array.isArray(list) ? list.filter((x) => typeof x === "string") : []
    return { servers: strings(value?.servers), sessions: strings(value?.sessions) }
  } catch {
    return { servers: [], sessions: [] }
  }
}

// `storage` is the device's own, not one server's.
export function createServersHome(storage: StoragePort) {
  let sources: ServerSource[] = []
  let filter = saved(storage)
  let route = parseRoute("")
  let stops: (() => void)[] = []
  const derive = () =>
    deriveServers(
      sources.map((s) => {
        const { read, offline, readAt } = s.home.getSnapshot()
        return {
          origin: s.origin,
          name: s.name,
          signedIn: s.signedIn,
          read,
          offline,
          readAt,
        }
      }),
      filter,
      route,
    )
  const store = createStore<ServersSnapshot>(derive())
  const render = () => store.set(derive())
  const choose = (next: ServerFilter) => {
    filter = next
    storage.set(KEY, JSON.stringify(next))
    render()
  }
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    setSources(next: ServerSource[]) {
      for (const stop of stops) stop()
      sources = next
      stops = next.map((s) => s.home.subscribe(render))
      render()
    },
    refresh() {
      for (const s of sources) if (s.signedIn) s.home.refresh()
    },
    // Ticked sessions under a ticked server are kept, and count again once it is unticked.
    toggleServer: (origin: string) =>
      choose({ ...filter, servers: toggleSession(filter.servers, origin) }),
    toggleSession: (key: string) =>
      choose({ ...filter, sessions: toggleSession(filter.sessions, key) }),
    showAll: () => choose({ servers: [], sessions: [] }),
    choose(tab: HomeTab) {
      route = { tab, awayView: null }
      render()
    },
    navigate(hash: string) {
      route = parseRoute(hash)
      render()
    },
  }
}

export type ServersHome = ReturnType<typeof createServersHome>
