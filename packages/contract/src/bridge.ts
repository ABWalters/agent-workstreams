// The contract between the viewer and a native shell (apps/ios). Both sides import this file, so
// it stays free of dependencies. The web side checks `capabilities`, never a version of the app.
import {
  type CommentBox,
  type PageResult,
  type PageState,
  parseCommentBox,
  parsePageResult,
  parsePageState,
} from "./page.ts"

export const BRIDGE_VERSION = 1

export const CAPABILITIES = ["haptics", "push", "drafts", "comments"] as const
export type Capability = (typeof CAPABILITIES)[number]

export const HAPTICS = ["success", "warning", "light"] as const
export type Haptic = (typeof HAPTICS)[number]

// Events the shell raises on the viewer's window.
export const READY_EVENT = "threadwrangler:native"
export const REPLY_EVENT = "threadwrangler:reply"

export type BridgeRequest =
  | { v: 1; id: string; type: "haptics.play"; payload: { kind: Haptic } }
  | { v: 1; id: string; type: "push.register"; payload: Record<string, never> }
  | { v: 1; id: string; type: "page.state"; payload: PageState }
  | { v: 1; id: string; type: "page.result"; payload: PageResult }
  // The comment box the shell should show, or none.
  | { v: 1; id: string; type: "comment.box"; payload: { box: CommentBox | null } }
  // Words of the page to quote in the reply.
  | { v: 1; id: string; type: "reply.quote"; payload: { quote: string } }
  // Edit and Retry tapped on the page's Sent card.
  | { v: 1; id: string; type: "sent.undo"; payload: { send: string } }
  | { v: 1; id: string; type: "sent.retry"; payload: Record<string, never> }
  // The page's first read failed. The app's own loader covers the page, so it has to hear this.
  | { v: 1; id: string; type: "page.failed"; payload: Record<string, never> }
export type RequestType = BridgeRequest["type"]

export type BridgeReply = {
  v: 1
  id: string
  type: "ok" | "unsupported" | "error"
  payload: { token?: string; message?: string }
}

export const CAPABILITY_OF: Record<RequestType, Capability> = {
  "haptics.play": "haptics",
  "push.register": "push",
  "page.state": "drafts",
  "page.result": "drafts",
  "reply.quote": "drafts",
  "sent.undo": "drafts",
  "sent.retry": "drafts",
  "page.failed": "drafts",
  "comment.box": "comments",
}

export function reply(
  id: string,
  type: BridgeReply["type"],
  payload: BridgeReply["payload"] = {},
): BridgeReply {
  return { v: BRIDGE_VERSION, id, type, payload }
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export type Parsed =
  | { ok: true; request: BridgeRequest }
  // `answer` is null when there is no id to answer to.
  | { ok: false; answer: BridgeReply | null }

export function parseRequest(value: unknown): Parsed {
  if (!record(value) || typeof value.id !== "string" || !/^[\w-]{1,64}$/.test(value.id)) {
    return { ok: false, answer: null }
  }
  const { id, type, payload, v } = value
  const refuse = (kind: "unsupported" | "error"): Parsed => ({
    ok: false,
    answer: reply(id, kind),
  })
  if (v !== BRIDGE_VERSION || typeof type !== "string" || !Object.hasOwn(CAPABILITY_OF, type)) {
    return refuse("unsupported")
  }
  if (!record(payload)) return refuse("error")
  const accept = (request: unknown): Parsed =>
    request
      ? { ok: true, request: { v: 1, id, type, payload: request } as BridgeRequest }
      : refuse("error")
  if (type === "page.state") return accept(parsePageState(payload))
  if (type === "page.result") return accept(parsePageResult(payload))
  if (type === "comment.box") return accept(parseCommentBox(payload))
  if (type === "reply.quote") {
    return accept(typeof payload.quote === "string" ? { quote: payload.quote } : null)
  }
  if (type === "sent.undo") {
    return accept(typeof payload.send === "string" ? { send: payload.send } : null)
  }
  if (type === "sent.retry" || type === "page.failed") return accept({})
  if (type === "haptics.play") {
    const kind = HAPTICS.find((h) => h === payload.kind)
    if (!kind) return refuse("error")
    return { ok: true, request: { v: 1, id, type, payload: { kind } } }
  }
  return { ok: true, request: { v: 1, id, type: type as "push.register", payload: {} } }
}

export function parseReply(value: unknown): BridgeReply | null {
  if (!record(value) || value.v !== BRIDGE_VERSION || typeof value.id !== "string") return null
  if (value.type !== "ok" && value.type !== "unsupported" && value.type !== "error") return null
  if (!record(value.payload)) return null
  const { token, message } = value.payload
  return reply(value.id, value.type, {
    ...(typeof token === "string" ? { token } : {}),
    ...(typeof message === "string" ? { message } : {}),
  })
}
