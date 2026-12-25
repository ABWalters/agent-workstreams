// /events: the viewer's live stream, the same messages as the local hub's. A stream ends after a
// few minutes, so a signed-out browser stops hearing; EventSource reconnects and is checked again.
// A browser that went away is noticed when a write fails.
import type { Hub } from "@threadwrangler/rules"

const HEARTBEAT_MS = 25_000
const STREAM_MS = 10 * 60 * 1000

// `probe` runs with each heartbeat: a quiet stream has no other way to notice lost storage.
export function changeStream(hub: Hub, probe: () => void): Response {
  const encoder = new TextEncoder()
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
  const writer = writable.getWriter()
  let open = true
  const stop = () => {
    if (!open) return
    open = false
    clearInterval(heartbeat)
    clearTimeout(end)
    off()
    writer.close().catch(() => {})
  }
  const write = (text: string) => {
    if (open) writer.write(encoder.encode(text)).catch(stop)
  }
  const off = hub.subscribe((change) => write(`event: change\ndata: ${JSON.stringify(change)}\n\n`))
  const heartbeat = setInterval(() => {
    write(": ping\n\n")
    probe()
  }, HEARTBEAT_MS)
  const end = setTimeout(stop, STREAM_MS)
  write(": connected\n\n")
  return new Response(readable, { headers: { "content-type": "text/event-stream" } })
}
