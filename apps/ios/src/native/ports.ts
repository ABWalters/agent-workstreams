// The app's side of the core's ports: a synchronous store, the hub over fetch, the live stream and
// whether the app is in front.
import { createHttpTransport, type Ports } from "@threadwrangler/core"
import { fetch as streamingFetch } from "expo/fetch"
import Storage from "expo-sqlite/kv-store"
import { AppState } from "react-native"
import { openStream } from "../logic/sse.ts"

export function createPorts(origin: string): Ports {
  // Kept apart for each hub.
  const key = (name: string) => `${origin} ${name}`
  return {
    storage: {
      get: (name) => Storage.getItemSync(key(name)),
      set: (name, value) => Storage.setItemSync(key(name), value),
    },
    transport: createHttpTransport((url, init) => fetch(url, init), origin),
    network: {
      openStream: (path) => openStream(`${origin}${path}`, streamingFetch),
      // A lost stream reconnects and re-reads by itself.
      onOnline: () => () => {},
    },
    focus: {
      isFocused: () => AppState.currentState === "active",
      onFocus(listener) {
        const listening = AppState.addEventListener("change", (state) => {
          if (state === "active") listener()
        })
        return () => listening.remove()
      },
    },
  }
}
