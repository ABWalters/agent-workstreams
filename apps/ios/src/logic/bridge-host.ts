// The native end of the bridge. The message handler is reachable from every frame, so a message
// counts only with the secret that was handed to the main frame after this load.
import {
  type BridgeReply,
  type BridgeRequest,
  CAPABILITIES,
  type Capability,
  parseRequest,
  READY_EVENT,
  REPLY_EVENT,
} from "../../../../packages/contract/src/bridge.ts"
import { COMMAND_EVENT, type PageCommand } from "../../../../packages/contract/src/page.ts"
import { isHubPage } from "./links.ts"

// Room for a composer state with a long reply in it.
const MAX_MESSAGE = 128_000

export type Incoming =
  | { kind: "request"; request: BridgeRequest }
  | { kind: "answer"; answer: BridgeReply }
  | { kind: "ignore" }

const IGNORE: Incoming = { kind: "ignore" }

export function receive(
  event: { data: string; url: string },
  secret: string | null,
  origin: string,
): Incoming {
  if (!secret || event.data.length > MAX_MESSAGE || !isHubPage(event.url, origin)) return IGNORE
  let envelope: { secret?: unknown; message?: unknown }
  try {
    envelope = JSON.parse(event.data) ?? {}
  } catch {
    return IGNORE
  }
  if (envelope.secret !== secret) return IGNORE
  const parsed = parseRequest(envelope.message)
  if (parsed.ok) return { kind: "request", request: parsed.request }
  return parsed.answer ? { kind: "answer", answer: parsed.answer } : IGNORE
}

// Run in the main frame after each load. `window.origin` is "null" in a sandboxed document even
// when its URL is on the hub, so such a page gets nothing.
export function bootstrapScript(
  secret: string,
  origin: string,
  capabilities: readonly Capability[] = CAPABILITIES,
): string {
  return `(function () {
  if (window.top !== window || window.origin !== ${JSON.stringify(origin)}) return
  var shim = window.ReactNativeWebView
  if (!shim) return
  var secret = ${JSON.stringify(secret)}
  var send = shim.postMessage.bind(shim)
  var stringify = JSON.stringify
  Object.defineProperty(window, "workstreamsNative", {
    configurable: true,
    value: Object.freeze({
      capabilities: Object.freeze(${JSON.stringify(capabilities)}),
      send: function (message) { send(stringify({ secret: secret, message: message })) },
    }),
  })
  window.dispatchEvent(new Event(${JSON.stringify(READY_EVENT)}))
})(); true;`
}

export function replyScript(answer: BridgeReply, origin: string): string {
  return `if (window.origin === ${JSON.stringify(origin)}) window.dispatchEvent(new CustomEvent(${JSON.stringify(REPLY_EVENT)}, { detail: ${JSON.stringify(answer)} })); true;`
}

// A tap on the app's composer, raised in the page.
export function commandScript(command: PageCommand, origin: string): string {
  return `if (window.origin === ${JSON.stringify(origin)}) window.dispatchEvent(new CustomEvent(${JSON.stringify(COMMAND_EVENT)}, { detail: ${JSON.stringify(command)} })); true;`
}
