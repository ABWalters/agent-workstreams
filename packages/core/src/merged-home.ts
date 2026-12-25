// Home over several servers: each is read by its own createHome, and this puts the readings
// together as one list, newest first. A server that cannot be reached shows what it showed last;
// a signed-out or outdated one shows nothing.
import type { HomeEntry, HomeResponse, RequestView, SessionSummary } from "@threadwrangler/contract"
import { deriveHome, type HomeTab, parseRoute } from "./home-model.ts"
import { nextThread } from "./next.ts"
import type { StoragePort } from "./ports.ts"
import { entryKey } from "./servers.ts"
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

// Which server is shown (null: all), and which of its sessions.
export type ServerFilter = { server: string | null; sessions: string[] }

type Route = ReturnType<typeof parseRoute>

export function stateOf(r: ServerReading): ServerState["state"] {
  if (!r.signedIn) return "signedOut"
  // A server from before Snooze sends no away list: the app cannot use it.
  if (r.read && r.read.away === undefined) return "outdated"
  if (r.offline) return "offline"
  return r.read ? "ok" : "loading"
}

const hidden = (state: ServerState["state"]) => state === "signedOut" || state === "outdated"

// The order the server itself sorts by: the last write, or when it came back.
const rank = ({ thread: w }: HomeEntry) =>
  w.back && w.back.at > w.updatedAt ? w.back.at : w.updatedAt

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
  // A server that is gone or signed out cannot stay chosen.
  const chosen = usable.some((r) => r.origin === filter.server) ? filter.server : null
  const shown = chosen ? usable.filter((r) => r.origin === chosen) : usable
  // Sessions belong to one server, so they filter only while one server shows.
  const only = shown.length === 1 ? shown[0] : undefined
  const picked = only && (chosen || readings.length === 1) ? filter.sessions : []
  const tag = <T extends object>(list: T[] | undefined, server: string) =>
    (list ?? []).map((item) => ({ ...item, server }))
  const entries = (of: (read: HomeResponse) => HomeEntry[] | undefined): ServerEntry[] =>
    shown
      .flatMap((r) => (r.read ? tag(of(r.read), r.origin) : []))
      .sort((a, b) => rank(b).localeCompare(rank(a)))
  const read: HomeResponse | undefined = shown.some((r) => r.read)
    ? {
        home: entries((x) => x.home),
        away: entries((x) => x.away),
        sessions: only?.read?.sessions ?? [],
        requests: shown.flatMap((r) => tag(r.read?.requests, r.origin)),
      }
    : undefined
  const times = shown.flatMap((r) => r.readAt ?? [])
  const home = deriveHome(read, picked, route, {
    // Each server says for itself that it is offline; the whole list is only when all are.
    offline: shown.length > 0 && shown.every((r) => r.offline),
    readAt: times.length > 0 ? Math.max(...times) : null,
  })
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
    server: chosen,
    // A card says which server it is from only while more than one shows.
    named: shown.length > 1,
    down: inState("offline"),
    signedOut: inState("signedOut"),
    outdatedServers: inState("outdated"),
    // Only signed-out and outdated ones are left: there is nothing to wait for.
    loading: home.loading && shown.length > 0,
  }
}

export type ServersSnapshot = ReturnType<typeof deriveServers>

// The one queue that moving between threads reads, over every server in Home's order. A thread on a
// server that cannot be reached is stepped over, unless it is the one on screen (`current`, a key).
export function queueEntries(state: ServersSnapshot, current: string): ServerEntry[] {
  const down = new Set(state.down.map((s) => s.origin))
  return state.all.filter((e) => !down.has(e.server) || entryKey(e) === current)
}

// The thread the composer offers once the one on screen is dealt with.
export const nextInQueue = (state: ServersSnapshot, current: string) =>
  nextThread(queueEntries(state, current), state.picked, current)

// One server as this reads it: its Home controller and how it is called.
export type ServerSource = {
  origin: string
  name: string
  signedIn: boolean
  home: {
    getSnapshot(): { read: HomeResponse | undefined; offline: boolean; readAt: number | null }
    subscribe(listener: () => void): () => void
    refresh(): void
    chooseSessions(ids: string[]): void
  }
}

const KEY = "server-filter"

function saved(storage: StoragePort): ServerFilter {
  try {
    const value = JSON.parse(storage.get(KEY) ?? "null") as Partial<ServerFilter> | null
    const sessions = Array.isArray(value?.sessions) ? value.sessions : []
    return { server: typeof value?.server === "string" ? value.server : null, sessions }
  } catch {
    return { server: null, sessions: [] }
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
    // A server's own pages (the web ones) read the sessions it was told.
    const one = next.server ?? (sources.length === 1 ? sources[0]?.origin : null)
    for (const s of sources) s.home.chooseSessions(s.origin === one ? next.sessions : [])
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
    // Another server starts with all of its sessions.
    chooseServer: (server: string | null) => choose({ server, sessions: [] }),
    chooseSessions: (sessions: string[]) => choose({ server: filter.server, sessions }),
    showAll: () => choose({ server: null, sessions: [] }),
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
