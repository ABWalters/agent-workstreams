// One server: its address and the core's controllers. Screens about one thread use that server's,
// through `useHub` inside its scope.
import {
  createHome,
  createNudger,
  createReply,
  createRequestActions,
  createSettings,
  createShelfActions,
  createStart,
  createStore,
  createTray,
  type Notices,
  type Reply,
  type SavedServer,
  type SharedQuiet,
  type Store,
} from "@threadwrangler/core"
import * as Haptics from "expo-haptics"
import { router } from "expo-router"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react"
import { AppState } from "react-native"
import type { Session } from "../logic/session.ts"
import { createPorts } from "../native/ports.ts"
import { register } from "../native/push.ts"
import { createPhoneVoice } from "../native/voice.ts"

export function createHub(
  origin: string,
  session: Session | null,
  // One for the whole app: there is one snackbar and one way to draw a page.
  shared: { notices: Notices; nativePage: Store<boolean> },
) {
  const ports = createPorts(origin, session)
  // A hosted server has no web view (it wants a browser session), and lacks what the app hides.
  const hosted = !!session
  // The last reading is kept, to show it while the server cannot be reached.
  const home = createHome(ports, { search: "", hash: "" }, undefined, null, { keep: true })
  // Every send, for the snackbar on whatever screen is up.
  const tray = createTray(ports.storage)
  const voice = createPhoneVoice(ports.transport)
  const start = createStart(ports, { tray, retryMs: 5000 })
  // One composer for each thread opened, so a send goes on when its page is left.
  const replies = new Map<string, Reply>()
  const reply = (thread: string) => {
    let found = replies.get(thread)
    if (!found) {
      found = createReply({
        thread,
        storage: ports.storage,
        ...(hosted ? {} : { voice }),
        transport: ports.transport,
        tray,
        title: () =>
          home.getSnapshot().all.find((e) => e.thread.id === thread)?.thread.title ?? thread,
        retryMs: 5000,
        onSent: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      })
      replies.set(thread, found)
    }
    return found
  }
  // Posts what an earlier moment left unfinished.
  const resume = () => {
    for (const e of tray.getSnapshot()) {
      if (e.kind === "batch" && e.thread) void reply(e.thread).sender.flush()
    }
    void start.flush()
  }
  const { notices } = shared
  return {
    tray,
    resume,
    reply,
    replies,
    origin,
    voice,
    // No more sends or writes: the server is gone from the list.
    close: ports.close,
    session,
    hosted,
    // Opens Settings, where the servers are.
    change: async () => router.push("/settings"),
    ports,
    // Hosted pages are always native.
    nativePage: hosted ? createStore(true) : shared.nativePage,
    home,
    start,
    notices,
    shelf: createShelfActions(ports.transport, notices),
    requests: createRequestActions(ports.transport, notices),
    nudge: createNudger(ports.transport),
    settings: createSettings(ports, notices),
  }
}

export type Hub = ReturnType<typeof createHub>

// Keeps one signed-in server current while it is mounted.
export const quietServer = ({ origin, settings }: Hub) => ({
  origin,
  data: () => settings.getSnapshot().data,
  put: settings.put,
})

export function Live(props: { hub: Hub; server: SavedServer; quiet: SharedQuiet }) {
  const { hub, server, quiet } = props
  // A quiet setting it has not had yet goes as soon as it answers.
  useEffect(() => {
    if (hub.hosted) return
    let sending = false
    const send = () => {
      const home = hub.home.getSnapshot()
      if (sending || home.offline || !home.read || !quiet.waiting(hub.origin)) return
      sending = true
      void quiet.flush(quietServer(hub)).finally(() => {
        sending = false
      })
    }
    send()
    return hub.home.subscribe(send)
  }, [hub, quiet])
  useEffect(() => hub.home.start(), [hub])
  useEffect(() => hub.resume(), [hub])
  // While the app is in front the server holds "needs you" notifications.
  useEffect(() => {
    if (hub.hosted) return
    const report = () => {
      if (AppState.currentState === "active") void hub.ports.transport.reportActive()
    }
    report()
    const timer = setInterval(report, 60_000)
    const listening = AppState.addEventListener("change", report)
    return () => {
      clearInterval(timer)
      listening.remove()
    }
  }, [hub])
  // Each time the app is opened the server learns this device's zone and whether it wants pushes.
  const { origin, name, push } = server
  useEffect(() => {
    if (hub.hosted) return
    const follow = () => {
      void register({ origin, name, push })
      void hub.settings.followZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    }
    follow()
    const listening = AppState.addEventListener("change", (state) => {
      if (state === "active") follow()
    })
    return () => listening.remove()
  }, [hub, origin, name, push])
  useEffect(() => {
    const listening = AppState.addEventListener("change", (state) => {
      // Back: finish what could not be. Put away: write what was typed.
      // A take stops when the app is left; what waited for the network or the mic is tried again.
      if (state === "background") hub.voice.interrupted("Recording stopped when you left.")
      if (state === "active") {
        hub.voice.returned()
        for (const reply of hub.replies.values()) void reply.sender.flush()
        hub.resume()
      } else for (const reply of hub.replies.values()) reply.save()
    })
    return () => listening.remove()
  }, [hub])
  return null
}

export const HubContext = createContext<Hub | null>(null)

export function useHub(): Hub {
  const hub = useContext(HubContext)
  if (!hub) throw new Error("no server")
  return hub
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}

// One snapshot of each store. `stores` must keep its identity while the servers do.
export function useEach<T>(stores: Store<T>[]): T[] {
  const last = useRef<T[]>([])
  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = stores.map((s) => s.subscribe(listener))
      return () => {
        for (const stop of stops) stop()
      }
    },
    [stores],
  )
  return useSyncExternalStore(subscribe, () => {
    const next = stores.map((s) => s.getSnapshot())
    if (next.length !== last.current.length || next.some((v, i) => v !== last.current[i])) {
      last.current = next
    }
    return last.current
  })
}
