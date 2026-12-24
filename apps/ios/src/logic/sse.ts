// The hub's event stream over a fetch that streams, shaped like the EventSource the core expects.
// It reconnects by itself, and gives up on a connection that has gone silent (the hub pings).
import type { StreamLike } from "@threadwrangler/core"

export type Chunks = {
  ok: boolean
  body: { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }> } } | null
}
export type StreamFetch = (url: string, init: { signal: AbortSignal }) => Promise<Chunks>

const CONNECTING = 0
const OPEN = 1
const CLOSED = 2

// Splits the text received so far into whole events and the unfinished rest.
export function takeEvents(buffer: string) {
  const parts = buffer.split("\n\n")
  const rest = parts.pop() ?? ""
  const events = parts.flatMap((part) => {
    let type = "message"
    const data: string[] = []
    for (const line of part.split("\n")) {
      if (line.startsWith("event:")) type = line.slice(6).trim()
      else if (line.startsWith("data:")) data.push(line.slice(5).trimStart())
    }
    return data.length > 0 ? [{ type, data: data.join("\n") }] : []
  })
  return { events, rest }
}

export function openStream(
  url: string,
  fetch: StreamFetch,
  { retryMs = 3000, silentMs = 60_000 } = {},
): StreamLike {
  const listeners = new Map<string, ((event: { data: string }) => void)[]>()
  let abort = new AbortController()
  let retry: ReturnType<typeof setTimeout> | undefined
  let silent: ReturnType<typeof setTimeout> | undefined
  const stream: StreamLike = {
    readyState: CONNECTING,
    onopen: null,
    onerror: null,
    addEventListener(type, listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener])
    },
    close() {
      stream.readyState = CLOSED
      clearTimeout(retry)
      clearTimeout(silent)
      abort.abort()
    },
  }
  const watch = () => {
    clearTimeout(silent)
    silent = setTimeout(() => abort.abort(), silentMs)
  }
  const run = async () => {
    abort = new AbortController()
    stream.readyState = CONNECTING
    try {
      watch()
      const response = await fetch(url, { signal: abort.signal })
      if (!response.ok || !response.body) throw new Error("no stream")
      stream.readyState = OPEN
      stream.onopen?.(undefined as never)
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        watch()
        const taken = takeEvents(buffer + decoder.decode(value, { stream: true }))
        buffer = taken.rest
        for (const event of taken.events) {
          for (const listener of listeners.get(event.type) ?? []) listener(event)
        }
      }
    } catch {
      // Reported below, as any other end.
    }
    clearTimeout(silent)
    if ((stream.readyState as number) === CLOSED) return
    stream.readyState = CONNECTING
    stream.onerror?.(undefined as never)
    retry = setTimeout(run, retryMs)
  }
  void run()
  return stream
}
