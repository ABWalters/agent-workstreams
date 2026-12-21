// Speaks the MCP Apps JSON-RPC dialect over postMessage to the host that embeds the card. Handshake:
// the card sends `ui/initialize` and waits for its result, then sends
// `ui/notifications/initialized`; the host sends nothing before that. After it, the host sends the
// tool result or a cancellation, and may send `ui/resource-teardown`, which the card answers. The
// card calls its app-only respond tool with `tools/call`.
import type { HostEvent, ToolResult } from "./card-view.ts"

// The MCP Apps protocol version this card speaks (the `ui/initialize` request).
export const APPS_PROTOCOL = "2026-01-26"

export type HostMessage = {
  jsonrpc?: string
  method?: string
  id?: number | string
  params?: unknown
  result?: unknown
  error?: unknown
}

export type HostConnection = {
  // Sends a request to the host and resolves with its result.
  call: (method: string, params: unknown) => Promise<unknown>
  // Feed every message the host posts to the card.
  receive: (msg: HostMessage | null | undefined) => void
}

export function connectHost(
  onEvent: (event: HostEvent) => void,
  post: (message: object) => void = (message) => window.parent.postMessage(message, "*"),
): HostConnection {
  const pending = new Map<number, (outcome: { result?: unknown; error?: unknown }) => void>()
  let nextId = 1

  const send = (message: object) => post({ jsonrpc: "2.0", ...message })

  const call = (method: string, params: unknown) =>
    new Promise<unknown>((resolve, reject) => {
      const id = nextId++
      pending.set(id, ({ result, error }) => {
        if (error) reject(new Error(JSON.stringify(error)))
        else resolve(result)
      })
      send({ id, method, params })
    })

  const receive = (msg: HostMessage | null | undefined) => {
    if (!msg || typeof msg !== "object") return
    // An answer to one of our requests: a response carries an id and no method.
    if (typeof msg.id === "number" && msg.method === undefined && pending.has(msg.id)) {
      const settle = pending.get(msg.id)
      pending.delete(msg.id)
      settle?.({ result: msg.result, error: msg.error })
      return
    }
    if (msg.method === "ui/notifications/tool-result") {
      onEvent({ type: "tool-result", result: (msg.params ?? {}) as ToolResult })
      return
    }
    if (msg.method === "ui/notifications/tool-cancelled") {
      const reason = (msg.params as { reason?: unknown } | undefined)?.reason
      onEvent({ type: "tool-cancelled", reason: typeof reason === "string" ? reason : undefined })
      return
    }
    if (msg.method === "ui/resource-teardown" && msg.id !== undefined) {
      send({ id: msg.id, result: {} })
    }
  }

  void call("ui/initialize", {
    protocolVersion: APPS_PROTOCOL,
    appInfo: { name: "status-hub-card", version: "0.1.0" },
    appCapabilities: {},
  }).then(() => send({ method: "ui/notifications/initialized", params: {} }))

  return { call, receive }
}
