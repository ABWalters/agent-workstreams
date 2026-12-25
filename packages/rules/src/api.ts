// The viewer's routes that both modes serve, over one Hub. An adapter authenticates the request,
// hands over the path under /api/ and turns the reply into a response. A thrown HubError is the
// caller's to map. What only one mode has (Start a thread, dictation, settings) stays there.
import type { HubApi } from "@threadwrangler/contract"
import { HubError } from "./errors.ts"
import type { Hub } from "./hub/hub.ts"
import { isThreadId } from "./hub/ids.ts"
import { parseReadRequest } from "./hub/read-marks.ts"

export type ApiRequest = {
  method: string
  // The decoded path segments after /api/.
  parts: string[]
  // The JSON object body, refused over `limit` bytes.
  read(limit?: number): Promise<Record<string, unknown>>
}

export type ApiReply =
  | { status: number; body?: unknown }
  // A stored asset to serve, as the store names it.
  | { asset: string | undefined }

export const UPLOAD_LIMIT = 8 * 1024 * 1024
export const READS_LIMIT = 64 * 1024
// What the user sends from a page.
const SENDS = new Set(["batches", "nudges", "assets"])

const method = (request: ApiRequest, wanted: string): ApiReply | null =>
  request.method === wanted ? null : { status: 405, body: { error: `use ${wanted}` } }

const threadId = (id: string): string => {
  if (!isThreadId(id)) throw new HubError(`"${id}" is not a thread id`)
  return id
}

const clientId = (body: Record<string, unknown>): string | undefined =>
  body.id === undefined ? undefined : String(body.id)

export function upload(body: Record<string, unknown>): { name: string; base64: string } {
  if (typeof body.name !== "string" || typeof body.base64 !== "string") {
    throw new HubError("send name and base64")
  }
  return { name: body.name, base64: body.base64 }
}

// Null when the path is none of these routes.
export async function hubRoute(hub: Hub, request: ApiRequest): Promise<ApiReply | null> {
  const [head, id, action, extra] = request.parts
  const length = request.parts.length
  if (head === "home" && length === 1 && request.method === "GET") {
    const body = (await hub.home()) satisfies HubApi["GET /api/home"]["response"]
    return { status: 200, body }
  }
  if (head === "threads" && id && length === 3 && SENDS.has(action as string)) {
    return onPage(hub, request, id, action as string)
  }
  if (head === "batches" && id && action === "retry" && length === 3) {
    const wrong = method(request, "POST")
    if (wrong) return wrong
    await hub.retry(id)
    return { status: 202 }
  }
  if (head === "batches" && id && length === 2) {
    const wrong = method(request, "DELETE")
    if (wrong) return wrong
    hub.undoBatch(id)
    return { status: 204 }
  }
  if (head !== "threads" || !id || !isThreadId(id)) return null
  if (action === "reads" && length === 3) {
    const wrong = method(request, "POST")
    if (wrong) return wrong
    const read = parseReadRequest(await request.read(READS_LIMIT))
    if (!read) return { status: 400, body: { error: "send action open, all, read or unread" } }
    hub.markRead(id, read)
    return { status: 204 }
  }
  // The user resolves or reopens one comment.
  if (action === "comments" && extra && length === 4) {
    const wrong = method(request, "POST")
    if (wrong) return wrong
    const { resolved } = await request.read(1024)
    if (typeof resolved !== "boolean") throw new HubError('"resolved" must be true or false')
    return { status: 200, body: hub.setCommentResolved(id, extra, resolved) }
  }
  // The user left a page: a finished one they have read is archived.
  if (action === "leave" && length === 3) {
    const wrong = method(request, "POST")
    if (wrong) return wrong
    return { status: 200, body: { archived: hub.tidy.leave(id) } }
  }
  // The user's Snooze, Archive, End snooze, Restore and Undo.
  if (action === "shelf" && length === 3) {
    const wrong = method(request, "POST")
    if (wrong) return wrong
    const { action: act, until } = await request.read(1024)
    hub.shelf.act(id, String(act), until)
    return { status: 204 }
  }
  if (request.method !== "GET") return null
  if (length === 2) {
    await hub.checkSession(id)
    const body = (await hub.pageView(id)) satisfies HubApi["GET /api/threads/:id"]["response"]
    return { status: 200, body }
  }
  if (action === "archive" && extra && length === 4) {
    return { status: 200, body: hub.archiveView(id, extra) }
  }
  if (action === "assets" && extra) return { asset: hub.assetPath(id, extra) }
  return null
}

// /api/threads/<thread>/…: what the user sends from a page.
async function onPage(
  hub: Hub,
  request: ApiRequest,
  id: string,
  action: string,
): Promise<ApiReply | null> {
  const wrong = method(request, "POST")
  if (wrong) return wrong
  const thread = threadId(id)
  if (action === "assets") {
    const { name, base64 } = upload(await request.read(UPLOAD_LIMIT))
    return { status: 201, body: { asset: hub.attachAsset(thread, name, base64) } }
  }
  const body = await request.read()
  if (action === "nudges") {
    return { status: 200, body: await hub.nudge(thread, clientId(body)) }
  }
  const batch = hub.submitBatch(thread, body.items, clientId(body))
  const holdMs = hub.holdLeft(batch.holdUntil)
  const receipt = { batch: batch.id, holdUntil: batch.holdUntil, holdMs }
  return {
    status: 201,
    body: receipt satisfies HubApi["POST /api/threads/:thread/batches"]["response"],
  }
}
