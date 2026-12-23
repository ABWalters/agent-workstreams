// What is refused, capped or added before and after anything else looks at a request.

// Reads at most `max` bytes. Returns null for a larger body.
export async function capBody(request: Request, max: number): Promise<Request | null> {
  if (!request.body) return request
  if (Number(request.headers.get("content-length") ?? 0) > max) return null
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > max) return null
    chunks.push(chunk)
  }
  return new Request(request, { body: await new Blob(chunks).arrayBuffer() })
}

export function secured(response: Response, cacheable: boolean): Response {
  const out = new Response(response.body, response)
  out.headers.set("x-content-type-options", "nosniff")
  out.headers.set("strict-transport-security", "max-age=31536000")
  out.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=()")
  if (!cacheable) out.headers.set("cache-control", "no-store")
  return out
}

// Ends an event stream at `endsAt`, when the token that opened it expires. The client reconnects
// with a fresh one.
export function endStreamAt(response: Response, endsAt: number): Response {
  if (!response.body) return response
  if (!response.headers.get("content-type")?.startsWith("text/event-stream")) return response
  const reader = response.body.getReader()
  let timer: ReturnType<typeof setTimeout> | undefined
  const stop = () => {
    clearTimeout(timer)
    return reader.cancel().catch(() => {})
  }
  const body = new ReadableStream<Uint8Array>({
    start() {
      // A cancelled reader reads as done, which closes this stream below.
      timer = setTimeout(stop, Math.max(0, endsAt - Date.now()))
    },
    async pull(controller) {
      const { done, value } = await reader.read()
      if (!done) return controller.enqueue(value)
      clearTimeout(timer)
      controller.close()
    },
    cancel: stop,
  })
  return new Response(body, response)
}
