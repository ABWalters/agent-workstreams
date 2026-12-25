// Every saved server, each with its own live connection, above the router: Home shows them merged,
// and a screen about one thread is scoped to its server.
import {
  addServer,
  changeServer,
  createNotices,
  createQueue,
  createServersHome,
  createSharedQuiet,
  createStore,
  removeServer,
  type SavedServer,
  type ServerLabel,
  type ServersHome,
  serverLabels,
  threadKey,
} from "@threadwrangler/core"
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { AppState } from "react-native"
import { sessionFor } from "../native/auth.ts"
import { OFFICIAL } from "../native/official.ts"
import { forgotten, serverId } from "../native/push.ts"
import { deviceStorage, forgetServer, saveServers } from "../native/storage.ts"
import { createHub, type Hub, HubContext, Live, useStore } from "./hub.tsx"

const NATIVE_PAGE = "native-page"

export type Selection = { server: string; id: string }

// What lasts as long as the app, whatever servers there are.
function createApp() {
  const notices = createNotices()
  // The app draws pages itself. Settings can switch this device back to the web ones, stored as "".
  const nativePage = createStore(deviceStorage.get(NATIVE_PAGE) !== "")
  const hubs = new Map<string, Hub>()
  return {
    notices,
    nativePage,
    // One setting for every server, with what an unreachable one is still owed.
    quiet: createSharedQuiet(deviceStorage),
    setNativePage(on: boolean) {
      deviceStorage.set(NATIVE_PAGE, on ? "on" : "")
      nativePage.set(on)
    },
    home: createServersHome(deviceStorage),
    // The walk through the queue, from Home until back there.
    queue: createQueue(),
    // The thread open beside the list on a wide screen.
    selection: createStore<Selection | null>(null),
    hub(server: SavedServer): Hub {
      let found = hubs.get(server.origin)
      if (!found) {
        const session = server.hosted ? sessionFor(server.origin) : null
        found = createHub(server.origin, session, { notices, nativePage })
        hubs.set(server.origin, found)
      }
      return found
    },
    drop(origin: string) {
      hubs.get(origin)?.close()
      hubs.delete(origin)
    },
  }
}

export type Entry = {
  server: SavedServer
  // What it is called and its sign: what every view shows.
  label: ServerLabel
  hub: Hub
  // A local server always is; a hosted one while it takes this device's sign-in.
  signedIn: boolean
}

type Servers = ReturnType<typeof createApp> & {
  entries: Entry[]
  entry: (origin: string) => Entry | undefined
  add: (server: SavedServer) => Promise<void>
  rename: (origin: string, name: string) => void
  setPush: (origin: string, push: boolean) => void
  remove: (origin: string) => Promise<void>
  signedIn: (origin: string) => void
  signOut: (origin: string) => Promise<void>
}

const Context = createContext<Servers | null>(null)

export function useServers(): Servers {
  const servers = useContext(Context)
  if (!servers) throw new Error("no servers")
  return servers
}

export function useServersHome(): ReturnType<ServersHome["getSnapshot"]> {
  return useStore(useServers().home)
}

export function HubScope({ server, children }: { server: string; children: ReactNode }) {
  const hub = useServers().entry(server)?.hub
  return hub ? <HubContext.Provider value={hub}>{children}</HubContext.Provider> : null
}

// What a thread's orb is coloured from: two servers can hold the same id.
export function useOrbId(id: string): string {
  const { entries } = useServers()
  const origin = useContext(HubContext)?.origin
  return origin && entries.length > 1 ? threadKey(origin, id) : id
}

export function ServersProvider(props: {
  // The saved list as the app started.
  saved: SavedServer[]
  // Which hosted servers had a sign-in then.
  signed: string[]
  // Shown in place of the app while there is no server.
  empty: ReactNode
  children: ReactNode
}) {
  const [app] = useState(createApp)
  const [list, setList] = useState(props.saved)
  const [signed, setSigned] = useState(() => new Set(props.signed))
  const latest = useRef(list)
  latest.current = list
  const mark = useMemo(
    () => (origin: string, on: boolean) =>
      setSigned((before) => {
        const next = new Set(before)
        if (on) next.add(origin)
        else next.delete(origin)
        return next
      }),
    [],
  )
  const commit = useMemo(
    () => (next: SavedServer[]) => {
      latest.current = next
      setList(next)
      void saveServers(next)
    },
    [],
  )

  const entries: Entry[] = useMemo(() => {
    const labels = serverLabels(list, OFFICIAL)
    return list.map((server) => ({
      server,
      label: labels.get(server.origin) as ServerLabel,
      hub: app.hub(server),
      signedIn: !server.hosted || signed.has(server.origin),
    }))
  }, [app, list, signed])

  useEffect(() => {
    app.home.setSources(
      entries.map((e) => ({
        origin: e.server.origin,
        name: e.label.name,
        signedIn: e.signedIn,
        home: e.hub.home,
      })),
    )
  }, [app, entries])

  // A sign-in the server no longer accepts.
  const hosted = list
    .filter((s) => s.hosted)
    .map((s) => s.origin)
    .join(" ")
  useEffect(() => {
    const stops = hosted
      .split(" ")
      .filter(Boolean)
      .map((origin) => sessionFor(origin).onEnded(() => mark(origin, false)))
    return () => {
      for (const stop of stops) stop()
    }
  }, [hosted, mark])

  // Each time the app is opened, a removed server that was away is told to stop.
  useEffect(() => {
    const retry = () => void forgotten.retry(latest.current.map((s) => s.origin))
    retry()
    const listening = AppState.addEventListener("change", (state) => {
      if (state === "active") retry()
    })
    return () => listening.remove()
  }, [])

  // Learns each server's own id, by which its pushes and links name it.
  const unnamed = list
    .filter((s) => !s.hosted && !s.id)
    .map((s) => s.origin)
    .join(" ")
  useEffect(() => {
    for (const origin of unnamed.split(" ").filter(Boolean)) {
      void serverId(origin).then((id) => {
        if (id) commit(changeServer(latest.current, origin, { id }))
      })
    }
  }, [unnamed, commit])

  const value = useMemo<Servers>(
    () => ({
      ...app,
      entries,
      entry: (origin) => entries.find((e) => e.server.origin === origin),
      async add(server) {
        const next = addServer(latest.current, server)
        // The same server at its old address is gone from the list.
        for (const old of latest.current) {
          if (!next.some((s) => s.origin === old.origin)) app.drop(old.origin)
        }
        if (server.hosted) mark(server.origin, true)
        commit(next)
      },
      rename: (origin, name) => commit(changeServer(latest.current, origin, { name })),
      setPush: (origin, push) => commit(changeServer(latest.current, origin, { push })),
      async remove(origin) {
        const entry = entries.find((e) => e.server.origin === origin)
        if (!entry) return
        // Before anything else: a queued message must not go out after this.
        entry.hub.close()
        if (entry.server.hosted) await entry.hub.session?.signOut()
        else await forgotten.forget(origin)
        commit(removeServer(latest.current, origin))
        app.selection.set(null)
        app.quiet.forget(origin)
        app.drop(origin)
        forgetServer(origin)
      },
      signedIn: (origin) => mark(origin, true),
      async signOut(origin) {
        app.selection.set(null)
        await sessionFor(origin).signOut()
        mark(origin, false)
      },
    }),
    [app, entries, commit, mark],
  )

  return (
    <Context.Provider value={value}>
      {entries.map((e) =>
        e.signedIn ? (
          <Live
            key={e.server.origin}
            hub={e.hub}
            server={{ ...e.server, name: e.label.name }}
            quiet={app.quiet}
          />
        ) : null,
      )}
      {entries.length === 0 ? props.empty : props.children}
    </Context.Provider>
  )
}
