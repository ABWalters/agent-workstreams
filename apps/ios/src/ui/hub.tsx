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
} from "@status-hub/core"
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
import { createPorts } from "../native/ports.ts"
import { register } from "../native/push.ts"

const NATIVE_PAGE = "native-page"

function createHub(origin: string) {
  const ports = createPorts(origin)
  const home = createHome(ports, { search: "", hash: "" })
  // Every send, for the snackbar on whatever screen is up.
  const tray = createTray(ports.storage)
  const start = createStart(ports, { tray, retryMs: 5000 })
  const notices = createNotices()
  // This device draws pages itself instead of showing the web ones (Settings).
  const nativePage = createStore(ports.storage.get(NATIVE_PAGE) === "on")
  // One composer for each workstream opened, so a send goes on when its page is left.
  const replies = new Map<string, Reply>()
  const reply = (workstream: string) => {
    let found = replies.get(workstream)
    if (!found) {
      found = createReply({
        workstream,
        storage: ports.storage,
        transport: ports.transport,
        tray,
        title: () =>
          home.getSnapshot().all.find((e) => e.workstream.id === workstream)?.workstream.title ??
          workstream,
        retryMs: 5000,
        onSent: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      })
      replies.set(workstream, found)
    }
    return found
  }
  // Posts what an earlier moment left unfinished.
  const resume = () => {
    for (const e of tray.getSnapshot()) {
      if (e.kind === "batch" && e.workstream) void reply(e.workstream).sender.flush()
    }
    void start.flush()
  }
  return {
    tray,
    resume,
    reply,
    replies,
    origin,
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
    // The workstream open beside the list on a wide screen.
    selection: createStore<string | null>(null),
  }
}

export type Hub = ReturnType<typeof createHub> & { change: () => Promise<void> }

const Context = createContext<Hub | null>(null)

export function HubProvider(props: {
  origin: string
  change: () => Promise<void>
  children: ReactNode
}) {
  const hub = useMemo(() => createHub(props.origin), [props.origin])
  useEffect(() => hub.home.start(), [hub])
  useEffect(() => hub.resume(), [hub])
  // While the app is in front the hub holds "needs you" notifications.
  useEffect(() => {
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
  const value = useMemo(() => ({ ...hub, change: props.change }), [hub, props.change])
  return <Context.Provider value={value}>{props.children}</Context.Provider>
}

export function useHub(): Hub {
  const hub = useContext(Context)
  if (!hub) throw new Error("no hub")
  return hub
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot)
}
