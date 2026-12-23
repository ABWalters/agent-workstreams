// The live connection. The hub's SSE says that something changed; it does not replay what was
// missed. A phone that wakes from sleep, or a page shown again from the back-forward cache, may
// have missed writes. So a client re-reads what it shows whenever the connection may have dropped.
import type { FocusPort, NetworkPort, StreamLike } from "./ports.ts"

// What a live `change` carries. `batch` is set when a submission lands, is undone or is sent.
// `home` is false only for a page write that leaves Home as it was.
export type Change = {
  workstream: string
  home: boolean
  batch?: { id: string; state: string }
  // Settings changed; no workstream did.
  settings?: boolean
}

export type LiveHandlers = {
  // A write happened on the hub.
  change(change: Change): void
  // The connection may have missed writes: re-read everything on screen.
  resync(): void
}

const CLOSED = 2

// Connects to /events and calls the handlers. Returns a function that disconnects.
export function connectLive(
  handlers: LiveHandlers,
  { network, focus }: { network: NetworkPort; focus: FocusPort },
): () => void {
  let source: StreamLike | undefined
  // Set by an error; the next open after it means the stream came back and may have missed writes.
  let broken = false
  const open = () => {
    if (!network.openStream) return
    source?.close()
    const next = network.openStream("/events")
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
    if (!focus.isFocused()) return
    if (!source || source.readyState === CLOSED) open()
    handlers.resync()
  }
  open()
  const offFocus = focus.onFocus(back)
  const offOnline = network.onOnline(() => handlers.resync())
  return () => {
    source?.close()
    offFocus()
    offOnline()
  }
}

// Which reads a write needs on a page for one workstream: its own page always when the write is
// for it, and Home only when Home's list may have changed.
export function readsFor(change: Change, workstream: string): { view: boolean; home: boolean } {
  return { view: change.workstream === workstream, home: change.home }
}

// Runs `fn` at most once per turn of `frame` (a browser passes its animation frame), however often
// it is asked in that time.
export function coalesce(
  fn: () => void,
  frame: (cb: () => void) => unknown = (cb) => queueMicrotask(cb),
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
