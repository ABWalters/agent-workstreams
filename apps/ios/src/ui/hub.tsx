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

function createHub(origin: string) {
  const ports = createPorts(origin)
  const home = createHome(ports, { search: "", hash: "" })
  const start = createStart(ports)
  const notices = createNotices()
  // One composer for each workstream opened, so a send goes on when its page is left.
  const replies = new Map<string, Reply>()
  const reply = (workstream: string) => {
    let found = replies.get(workstream)
    if (!found) {
      found = createReply({
        workstream,
        storage: ports.storage,
        transport: ports.transport,
        onSent: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      })
      replies.set(workstream, found)
    }
    return found
  }
  return {
    reply,
    replies,
    origin,
    ports,
    home,
    start,
    notices,
    shelf: createShelfActions(ports.transport, notices),
    requests: createRequestActions(ports.transport, start, notices),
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
      for (const reply of hub.replies.values()) {
        // Put away: write what was typed. Back: finish what could not be.
        if (state === "active") void reply.sender.flush()
        else reply.save()
      }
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
