// The browser's side of the core's ports, and the one instance of each shared service.
import {
  createHttpTransport,
  createNotices,
  createNudger,
  createRequestActions,
  createSettings,
  createShelfActions,
  createTray,
  type Ports,
  type StoragePort,
} from "@threadwrangler/core"
import { rememberTitles } from "./titles.ts"

// Every call reads the global at that moment, so a full or blocked store only loses the memory.
const stored = (area: () => Storage): StoragePort => ({
  get(key) {
    try {
      return area().getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      area().setItem(key, value)
    } catch {}
  },
})

export const storage = stored(() => localStorage)
// This tab's own, over its page loads.
export const tabStorage = stored(() => sessionStorage)
const http = createHttpTransport((url, init) => fetch(url, init))
export const transport: typeof http = {
  ...http,
  async getHome() {
    const home = await http.getHome()
    rememberTitles(home)
    return home
  },
}

export const ports: Ports = {
  storage,
  transport,
  network: {
    openStream: typeof EventSource === "undefined" ? undefined : (path) => new EventSource(path),
    onOnline(listener) {
      window.addEventListener("online", listener)
      return () => window.removeEventListener("online", listener)
    },
  },
  focus: {
    isFocused: () => document.visibilityState === "visible",
    onFocus(listener) {
      document.addEventListener("visibilitychange", listener)
      // A page shown again from the back-forward cache.
      window.addEventListener("pageshow", listener)
      return () => {
        document.removeEventListener("visibilitychange", listener)
        window.removeEventListener("pageshow", listener)
      }
    },
  },
}

export const notices = createNotices()
export const tray = createTray(storage)
export const requestActions = createRequestActions(transport, notices)
export const shelfActions = createShelfActions(transport, notices)
export const nudge = createNudger(transport)
export const settings = createSettings(ports, notices)
export const nextFrame = (run: () => void) => requestAnimationFrame(() => run())
