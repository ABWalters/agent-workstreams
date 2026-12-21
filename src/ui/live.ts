// The viewer's live connection. The hub's SSE says that something changed; it does not replay what
// was missed. A phone that wakes from sleep, or a page shown again from the back-forward cache, may
// have missed writes. So the viewer re-reads what it shows whenever the connection may have dropped.
import type { Change } from "./api.ts"

export type LiveHandlers = {
  // A write happened on the hub.
  change(change: Change): void
  // The connection may have missed writes: re-read everything on screen.
  resync(): void
}

// How the connection opens its stream and listens to the page. Tests pass fakes; the page passes
// the browser's. `openStream` is absent where the browser has no EventSource.
export type LiveEnv = {
  openStream?: (url: string) => EventSourceLike
  document: {
    visibilityState: string
    addEventListener(type: string, listener: () => void): void
    removeEventListener(type: string, listener: () => void): void
  }
  window: {
    addEventListener(type: string, listener: () => void): void
    removeEventListener(type: string, listener: () => void): void
  }
}

export type EventSourceLike = {
  readyState: number
  onopen: ((event: Event) => void) | null
  onerror: ((event: Event) => void) | null
  addEventListener(type: string, listener: (event: { data: string }) => void): void
  close(): void
}

const CLOSED = 2

// Connects to /events and calls the handlers. Returns a function that disconnects.
export function connectLive(handlers: LiveHandlers, env: LiveEnv = browserEnv()): () => void {
  let source: EventSourceLike | undefined
  // Set by an error; the next open after it means the stream came back and may have missed writes.
  let broken = false
  const open = () => {
    if (!env.openStream) return
    source?.close()
    const next = env.openStream("/events")
    next.addEventListener("change", (event) => {
      handlers.change(JSON.parse(event.data) as Change)
    })
    next.onerror = () => {
      broken = true
    }
    next.onopen = () => {
      if (!broken) return
      broken = false
      handlers.resync()
    }
    source = next
  }
  // A closed stream does not reconnect by itself (a page restored from the back-forward cache can
  // come back that way), so it is opened again here, then everything is re-read.
  const back = () => {
    if (env.document.visibilityState !== "visible") return
    if (!source || source.readyState === CLOSED) open()
    handlers.resync()
  }
  const online = () => handlers.resync()
  const pageshow = () => back()
  open()
  env.document.addEventListener("visibilitychange", back)
  env.window.addEventListener("pageshow", pageshow)
  env.window.addEventListener("online", online)
  return () => {
    source?.close()
    env.document.removeEventListener("visibilitychange", back)
    env.window.removeEventListener("pageshow", pageshow)
    env.window.removeEventListener("online", online)
  }
}

// Which reads a write needs on a page for one workstream: its own page always when the write is
// for it, and Home only when Home's list may have changed.
export function readsFor(change: Change, workstream: string): { view: boolean; home: boolean } {
  return { view: change.workstream === workstream, home: change.home }
}

// Runs `fn` at most once per animation frame, however often it is asked in that frame.
export function coalesce(
  fn: () => void,
  frame: (cb: () => void) => unknown = (cb) => requestAnimationFrame(() => cb()),
): () => void {
  let queued = false
  return () => {
    if (queued) return
    queued = true
    frame(() => {
      queued = false
      fn()
    })
  }
}

function browserEnv(): LiveEnv {
  return {
    openStream: typeof EventSource === "undefined" ? undefined : (url) => new EventSource(url),
    document,
    window,
  }
}
