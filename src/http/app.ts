// HTTP surface: /mcp (Streamable HTTP), /api (the viewer's JSON), /events (SSE for live reload)
// and the built viewer. Each route is a thin call into the hub. Every request first passes the
// guard in security.ts (Host, Origin, JSON writes).
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { extname, join, normalize } from "node:path"
import { isFileId } from "@threadwrangler/contract"
import type { ToolCall } from "@threadwrangler/mcp"
import { createEvents, type Timing } from "@threadwrangler/mcp"
import {
  BatchError,
  HubError,
  hubRoute,
  IMAGE_TYPES,
  isThreadId,
  PICTURE_CACHE,
  UPLOAD_LIMIT,
  upload,
} from "@threadwrangler/rules"
import type { Hub } from "../hub/hub.ts"
import { mcpHandler } from "../mcp/handler.ts"
import type { Push } from "../push/push.ts"
import { ASSET_CSP, HTML_CSP, refuse, VIEWER_CSP } from "./security.ts"
import { type SettingsService, settingsRoutes } from "./settings.ts"
import { MAX_BODY_BYTES, Voice } from "./voice.ts"

export type AppOptions = {
  hub: Hub
  viewerDir: string
  // Host names the hub answers to (see security.ts allowedHosts).
  allowed: ReadonlySet<string>
  // Where people open the hub, for example http://127.0.0.1:8780. Tool results link pages with it.
  publicUrl: string
  // Where MCP tool calls are recorded.
  toolLog?: (call: ToolCall) => void
  // How often event subscribers are served; tests shorten it.
  eventTiming?: Timing
  // Speech to text for dictation; without one the route answers 503.
  voice?: Voice
  // Phone pushes; without it the token routes answer 404.
  push?: Push
  // What Settings reads and writes; without it those routes answer 404.
  settings?: SettingsService
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".diff": "text/plain; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
}

// A 5 MB picture is about 6.7 MB as base64.
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

export function createHandler({
  hub,
  viewerDir,
  allowed,
  publicUrl,
  toolLog,
  eventTiming,
  voice = new Voice(() => null),
  push,
  settings,
}: AppOptions) {
  // The events layer is shared by every MCP request, so a poll lease made by one request is found
  // by the next.
  const serveMcp = mcpHandler(hub, publicUrl, createEvents(hub, eventTiming), toolLog)
  const serveSettings = settings && settingsRoutes(settings, push)
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      const url = new URL(req.url ?? "/", "http://hub")
      const path = url.pathname
      const method = req.method ?? "GET"
      const isWrite =
        (path.startsWith("/api/") && WRITE_METHODS.has(method)) ||
        (path === "/mcp" && method === "POST")
      const refusal = refuse(req, allowed, isWrite)
      if (refusal) return json(res, refusal.status, { error: refusal.error })
      if (path === "/mcp") return await serveMcp(req, res)
      // Only the user's clients write here; agents use /mcp.
      if (isWrite) push?.active()
      if (path === "/events") return changes(req, res, hub)
      if (path === "/api/active" && method === "POST") return (res.writeHead(204).end(), undefined)
      if (path === "/api/server" && method === "GET" && push) {
        return json(res, 200, { id: push.tokens.id() })
      }
      if (path === "/api/push/tokens" && push) return await pushTokens(req, res, push)
      const answer = await serveSettings?.(req, path, () => readJson(req, 4096))
      if (answer) return json(res, answer.status, answer.body)
      if (path.startsWith("/api/")) return await api(req, res, hub, url, voice)
      if (path.startsWith("/p/")) return pushed(res, push, path.slice(3))
      return viewer(res, viewerDir, path)
    } catch (error) {
      if (error instanceof BatchError) {
        return json(res, 400, { error: error.message, items: error.items })
      }
      if (error instanceof HubError) return json(res, error.status, { error: error.message })
      console.error(error)
      return json(res, 500, { error: "internal error" })
    }
  }
}

// A phone registers for pushes, or stops them. The guard in security.ts has already run.
async function pushTokens(req: IncomingMessage, res: ServerResponse, push: Push) {
  if (req.method !== "POST" && req.method !== "DELETE") {
    return json(res, 405, { error: "use POST or DELETE" })
  }
  const { token, name } = await readJson(req, 1024)
  if (req.method === "POST") push.tokens.add(token, name)
  else push.tokens.remove(token)
  res.writeHead(204)
  res.end()
}

// Where a tapped push goes: the thread it referred to, or Home.
function pushed(res: ServerResponse, push: Push | undefined, ref: string) {
  const id = push?.resolve(ref)
  res.writeHead(302, { location: id ? `/thread/${id}` : "/", "cache-control": "no-store" })
  res.end()
}

function changes(req: IncomingMessage, res: ServerResponse, hub: Hub) {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  })
  res.write(": connected\n\n")
  const off = hub.subscribe((change) => {
    res.write(`event: change\ndata: ${JSON.stringify(change)}\n\n`)
  })
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000)
  req.on("close", () => {
    clearInterval(heartbeat)
    off()
  })
}

async function api(req: IncomingMessage, res: ServerResponse, hub: Hub, url: URL, voice: Voice) {
  const parts = url.pathname.split("/").slice(2).map(decodeURIComponent)
  if (parts[0] === "sessions" && parts.length === 1) {
    if (req.method !== "GET") return json(res, 405, { error: "use GET" })
    return json(res, 200, await hub.desk.sessions())
  }
  if (parts[0] === "sessions" && parts.length === 2) {
    if (req.method !== "GET") return json(res, 405, { error: "use GET" })
    const found = await hub.desk.knownSession(parts[1] as string)
    return found ? json(res, 200, found) : json(res, 404, { error: "unknown session" })
  }
  if (parts[0] === "requests") {
    if (parts.length === 1) {
      if (req.method !== "POST") return json(res, 405, { error: "use POST" })
      const body = await readJson(req)
      const sent = await hub.desk.submit(body)
      const holdMs = hub.holdLeft(sent.holdUntil)
      return json(res, 201, { request: sent.id, holdUntil: sent.holdUntil, holdMs })
    }
    if (parts.length === 2 && req.method === "DELETE") {
      hub.desk.undo(parts[1] as string)
      res.writeHead(204)
      res.end()
      return
    }
    if (parts.length === 3 && parts[2] === "retry" && req.method === "POST") {
      const body = await readJson(req)
      await hub.desk.retry(parts[1] as string, body.to)
      res.writeHead(202)
      res.end()
      return
    }
    return json(res, 405, { error: "use POST, or DELETE on a request" })
  }
  if (parts[0] === "transcribe" && parts.length === 1) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    return json(res, 200, await voice.handle(await readJson(req, MAX_BODY_BYTES)))
  }
  if (parts[0] === "uploads") {
    if (req.method === "GET" && parts[1] && parts.length === 2) {
      return asset(res, hub.desk.uploadPath(parts[1]))
    }
    if (req.method === "POST" && parts.length === 1) {
      const { name, base64 } = upload(await readJson(req, UPLOAD_LIMIT))
      return json(res, 201, { asset: hub.desk.putUpload(name, base64) })
    }
    return json(res, 405, { error: "use POST, or GET on an upload" })
  }
  const [head, id, sub, file] = parts
  if (head === "threads" && id && isThreadId(id) && sub === "files" && file) {
    return await files(req, res, hub, id, parts.slice(3))
  }
  const reply = await hubRoute(hub, {
    method: req.method ?? "GET",
    parts,
    read: (limit) => readJson(req, limit),
  })
  if (!reply) return json(res, 404, { error: "no such route" })
  if ("asset" in reply) return asset(res, reply.asset)
  if (reply.body !== undefined) return json(res, reply.status, reply.body)
  res.writeHead(reply.status)
  res.end()
}

// One attached file: its content to render, the stored picture or PDF, or that it was read.
async function files(
  req: IncomingMessage,
  res: ServerResponse,
  hub: Hub,
  id: string,
  [file, action]: string[],
) {
  if (!isFileId(file as string)) return json(res, 404, { error: "no such file" })
  if (action === "read") {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    const { version } = await readJson(req, 256)
    hub.markFileRead(id, file as string, Number(version))
    res.writeHead(204)
    res.end()
    return
  }
  if (req.method !== "GET") return json(res, 405, { error: "use GET" })
  if (action === undefined) return json(res, 200, hub.file(id, file as string))
  if (action !== "raw") return json(res, 404, { error: "no such route" })
  const { path, format, name } = hub.fileRaw(id, file as string)
  // Only pictures and PDF are served as bytes; text is only ever rendered by the viewer.
  if ((format !== "image" && format !== "pdf") || !existsSync(path)) {
    return json(res, 404, { error: "no such file" })
  }
  const ext = name.slice(name.lastIndexOf(".")).toLowerCase()
  res.writeHead(200, {
    "content-type": format === "pdf" ? "application/pdf" : (TYPES[ext] ?? "image/png"),
    "content-security-policy": format === "pdf" ? "default-src 'none'" : ASSET_CSP,
    "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
    "x-content-type-options": "nosniff",
  })
  createReadStream(path).pipe(res)
}

// Images and SVG are served with a CSP that forbids scripts and loads, so an SVG opened directly
// cannot run in the hub's origin. An HTML page gets the stricter HTML_CSP below.
function asset(res: ServerResponse, path: string | undefined) {
  if (!path || !existsSync(path)) return json(res, 404, { error: "no such image" })
  const ext = extname(path)
  if (ext === ".html") return htmlAsset(res, path)
  res.writeHead(200, {
    "content-type": TYPES[ext] ?? "application/octet-stream",
    "content-security-policy": ASSET_CSP,
    "x-content-type-options": "nosniff",
    ...(IMAGE_TYPES.has(ext) ? { "cache-control": PICTURE_CACHE } : {}),
  })
  createReadStream(path).pipe(res)
}

// Reports the page's height to the viewer (postMessage), so the frame fits its content.
const HEIGHT_REPORTER =
  '<script>new ResizeObserver(() => parent.postMessage({ threadwranglerHeight: Math.ceil(document.body.getBoundingClientRect().bottom) }, "*")).observe(document.body)</script>'

function htmlAsset(res: ServerResponse, path: string) {
  const html = readFileSync(path, "utf8")
  const withReporter = html.includes("</body>")
    ? html.replace("</body>", () => `${HEIGHT_REPORTER}</body>`)
    : `${html}${HEIGHT_REPORTER}`
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "content-security-policy": HTML_CSP,
    "x-content-type-options": "nosniff",
  })
  res.end(withReporter)
}

function viewer(res: ServerResponse, viewerDir: string, path: string) {
  const relative =
    path === "/" || !extname(path) ? "index.html" : normalize(path).replace(/^\/+/, "")
  const file = join(viewerDir, relative)
  if (!file.startsWith(viewerDir) || !existsSync(file) || !statSync(file).isFile()) {
    const index = join(viewerDir, "index.html")
    if (!existsSync(index))
      return json(res, 503, { error: "viewer is not built; run the app build" })
    return send(res, index)
  }
  return /^\/panel(\/|$)/.test(path) ? sendPanel(res, file) : send(res, file)
}

// The entry page for the side panel carries its class from the start, so a dark host never sees a
// white flash before the script runs.
function sendPanel(res: ServerResponse, file: string) {
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-cache",
    "content-security-policy": VIEWER_CSP,
    "x-content-type-options": "nosniff",
  })
  res.end(readFileSync(file, "utf8").replace("<html ", '<html class="panel" '))
}

function send(res: ServerResponse, file: string) {
  // The service worker and the entry page must always be re-checked, or an old shell lingers.
  const revalidate =
    file.endsWith("sw.js") || file.endsWith(".html") || file.endsWith(".webmanifest")
  res.writeHead(200, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    ...(revalidate ? { "cache-control": "no-cache" } : {}),
    "content-security-policy": VIEWER_CSP,
    "x-content-type-options": "nosniff",
  })
  res.end(readFileSync(file))
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json", "x-content-type-options": "nosniff" })
  res.end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage, limit?: number): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (limit !== undefined && size > limit) throw new HubError("The request is too large.", 413)
    chunks.push(chunk as Buffer)
  }
  const text = Buffer.concat(chunks).toString("utf8")
  if (!text) return {}
  try {
    const value = JSON.parse(text)
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new HubError("body must be a JSON object")
    }
    return value as Record<string, unknown>
  } catch (error) {
    if (error instanceof HubError) throw error
    throw new HubError("body is not valid JSON")
  }
}
