// The connected hub: its address and the core's controllers, shared by every screen.
import {
  createHome,
  createNotices,
  createNudger,
  createReply,
  createRequestActions,
  createSettings,
  createShelfActions,
  createStart,
  createStore,
  createTray,
  type Reply,
  type Store,
} from "@threadwrangler/core"
import * as Haptics from "expo-haptics"
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react"
import { AppState } from "react-native"
import type { Session } from "../logic/session.ts"
import { createPorts } from "../native/ports.ts"
import { register } from "../native/push.ts"

const NATIVE_PAGE = "native-page"

function createHub(origin: string, session: Session | null) {
  const ports = createPorts(origin, session)
  // A hosted hub has no web view (it wants a browser session), and lacks what the app hides.
  const hosted = !!session
  const home = createHome(ports, { search: "", hash: "" })
  // Every send, for the snackbar on whatever screen is up.
  const tray = createTray(ports.storage)
  const start = createStart(ports, { tray, retryMs: 5000 })
  const notices = createNotices()
  // The app draws pages itself. Settings can switch this device back to the web ones, stored as "".
  const nativePage = createStore(hosted || ports.storage.get(NATIVE_PAGE) !== "")
  // One composer for each thread opened, so a send goes on when its page is left.
  const replies = new Map<string, Reply>()
  const reply = (thread: string) => {
    let found = replies.get(thread)
    if (!found) {
      found = createReply({
        thread,
        storage: ports.storage,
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
  return {
    tray,
    resume,
    reply,
    replies,
    origin,
    session,
    hosted,
    ports,
    nativePage,
    setNativePage(on: boolean) {
      ports.storage.set(NATIVE_PAGE, on ? "on" : "")
      nativePage.set(on)
    },
    home,
    start,
    notices,
    shelf: createShelfActions(ports.transport, notices),
    requests: createRequestActions(ports.transport, notices),
    nudge: createNudger(ports.transport),
    settings: createSettings(ports, notices),
    // The thread open beside the list on a wide screen.
    selection: createStore<string | null>(null),
  }
}

type Leave = { change: () => Promise<void>; signOut: () => Promise<void> }

export type Hub = ReturnType<typeof createHub> & Leave

const Context = createContext<Hub | null>(null)

export function HubProvider(
  props: Leave & { origin: string; session: Session | null; children: ReactNode },
) {
  const hub = useMemo(() => createHub(props.origin, props.session), [props.origin, props.session])
  useEffect(() => hub.home.start(), [hub])
  useEffect(() => hub.resume(), [hub])
  // While the app is in front the hub holds "needs you" notifications.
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
  // Each time the app is opened the hub learns this device's zone and whether it wants pushes.
  useEffect(() => {
    if (hub.hosted) return
    const follow = () => {
      void register(hub.origin)
      void hub.settings.followZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
    }
    follow()
    const listening = AppState.addEventListener("change", (state) => {
      if (state === "active") follow()
    })
    return () => listening.remove()
  }, [hub])
  useEffect(() => {
    const listening = AppState.addEventListener("change", (state) => {
      // Back: finish what could not be. Put away: write what was typed.
      if (state === "active") {
        for (const reply of hub.replies.values()) void reply.sender.flush()
        hub.resume()
      } else for (const reply of hub.replies.values()) reply.save()
    })
    return () => listening.remove()
  }, [hub])
  const value = useMemo(
    () => ({ ...hub, change: props.change, signOut: props.signOut }),
    [hub, props.change, props.signOut],
  )
  return <Context.Provider value={value}>{props.children}</Context.Provider>
}

export function useHub(): Hub {
  const hub = useContext(Context)
  if (!hub) throw new Error("no server")
  return hub
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
