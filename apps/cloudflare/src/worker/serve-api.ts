// /api/* inside the Durable Object: the shared viewer routes, plus listing and creating a
// thread. The Worker has already checked the session and the origin.
import { type Hub, HubError, hubRoute, IMAGE_TYPES, PICTURE_CACHE } from "@threadwrangler/rules"
import type { SqliteStore } from "../storage/sqlite-store.ts"
import { IMPORT_PREFIX, serveImport, type Transaction } from "./import.ts"

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  diff: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
}
// A picture runs and loads nothing; an <Html> page runs its own scripts in an opaque origin.
const ASSET_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
const HTML_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; sandbox allow-scripts"
// Tells the viewer how tall an <Html> page is, so its frame fits.
const HEIGHT_REPORTER =
  '<script>new ResizeObserver(() => parent.postMessage({ threadwranglerHeight: Math.ceil(document.body.getBoundingClientRect().bottom) }, "*")).observe(document.body)</script>'

async function body(request: Request, limit?: number): Promise<Record<string, unknown>> {
  const text = await request.text()
  if (limit !== undefined && text.length > limit) {
    throw new HubError("The request is too large.", 413)
  }
  if (!text) return {}
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new HubError("body is not valid JSON")
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new HubError("body must be a JSON object")
  }
  return value as Record<string, unknown>
}

function asset(store: SqliteStore, ref: string | undefined): Response {
  const bytes = ref ? store.readAsset(ref) : undefined
  if (!ref || !bytes) return Response.json({ error: "no such image" }, { status: 404 })
  const ext = ref.slice(ref.lastIndexOf(".") + 1)
  const html = ext === "html"
  let content: BodyInit = bytes
  if (html) {
    const source = new TextDecoder().decode(bytes)
    content = source.includes("</body>")
      ? source.replace("</body>", () => `${HEIGHT_REPORTER}</body>`)
      : `${source}${HEIGHT_REPORTER}`
  }
  return new Response(content, {
    headers: {
      "content-type": TYPES[ext] ?? "application/octet-stream",
      "content-security-policy": html ? HTML_CSP : ASSET_CSP,
      ...(IMAGE_TYPES.has(`.${ext}`) ? { "cache-control": PICTURE_CACHE } : {}),
    },
  })
}

export async function serveApi(
  hub: Hub,
  store: SqliteStore,
  transaction: Transaction,
  request: Request,
): Promise<Response> {
  if (new URL(request.url).pathname.startsWith(IMPORT_PREFIX)) {
    return serveImport(store, transaction, request)
  }
  const parts = new URL(request.url).pathname.split("/").slice(2).map(decodeURIComponent)
  if (parts.length === 1 && parts[0] === "threads") {
    if (request.method === "GET") {
      return Response.json(hub.list().map((entry) => entry.thread))
    }
    if (request.method === "POST") {
      const { id, title } = await body(request)
      if (typeof id !== "string" || typeof title !== "string") {
        throw new HubError("send id and title")
      }
      return Response.json(hub.create({ id, title, owner: null }), { status: 201 })
    }
  }
  const read = (limit?: number) => body(request, limit)
  const reply = await hubRoute(hub, { method: request.method, parts, read })
  if (!reply) return Response.json({ error: "no such route" }, { status: 404 })
  if ("asset" in reply) return asset(store, reply.asset)
  if (reply.body === undefined) return new Response(null, { status: reply.status })
  return Response.json(reply.body, { status: reply.status })
}
