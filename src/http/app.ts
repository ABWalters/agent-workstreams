// HTTP surface: /mcp (Streamable HTTP), /api (the viewer's JSON), /events (SSE for live reload)
// and the built viewer. Each route is a thin call into the hub. Every request first passes the
// guard in security.ts (Host, Origin, JSON writes).
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { extname, join, normalize } from "node:path"
import { createEvents, type Timing } from "@status-hub/mcp"
import { BatchError, HubError } from "@status-hub/rules"
import type { Hub } from "../hub/hub.ts"
import { parseReadRequest } from "../hub/reads.ts"
import { mcpHandler } from "../mcp/handler.ts"
import type { Push } from "../push/push.ts"
import { isWorkstreamId } from "../store/ids.ts"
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
const UPLOAD_LIMIT = 8 * 1024 * 1024

function upload(body: Record<string, unknown>): { name: string; base64: string } {
  if (typeof body.name !== "string" || typeof body.base64 !== "string") {
    throw new HubError("send name and base64")
  }
  return { name: body.name, base64: body.base64 }
}

const READS_LIMIT = 64 * 1024

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

export function createHandler({
  hub,
  viewerDir,
  allowed,
  publicUrl,
  eventTiming,
  voice = new Voice(() => null),
  push,
  settings,
}: AppOptions) {
  // The events layer is shared by every MCP request, so a poll lease made by one request is found
  // by the next.
  const serveMcp = mcpHandler(hub, publicUrl, createEvents(hub, eventTiming))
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
  const { token } = await readJson(req, 1024)
  if (req.method === "POST") push.tokens.add(token)
  else push.tokens.remove(token)
  res.writeHead(204)
  res.end()
}

// Where a tapped push goes: the workstream it referred to, or Home.
function pushed(res: ServerResponse, push: Push | undefined, ref: string) {
  const id = push?.resolve(ref)
  res.writeHead(302, { location: id ? `/w/${id}` : "/", "cache-control": "no-store" })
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
  if (req.method === "GET" && parts[0] === "home" && parts.length === 1) {
    return json(res, 200, await hub.home())
  }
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
  // A picture the user attaches: to a workstream (reply, comment, answer) or, with no workstream
  // yet, to a new request. Both store the checked bytes and answer with the asset name.
  if (parts[0] === "w" && parts[1] && parts[2] === "assets" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    if (!isWorkstreamId(parts[1])) throw new HubError(`"${parts[1]}" is not a workstream id`)
    const { name, base64 } = upload(await readJson(req, UPLOAD_LIMIT))
    return json(res, 201, { asset: hub.attachAsset(parts[1], name, base64) })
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
  // Submit a batch of responses for one workstream; undo a held batch by id.
  if (parts[0] === "w" && parts[1] && parts[2] === "batches" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    if (!isWorkstreamId(parts[1])) throw new HubError(`"${parts[1]}" is not a workstream id`)
    const body = await readJson(req)
    const clientId = body.id === undefined ? undefined : String(body.id)
    const batch = hub.submitBatch(parts[1], body.items, clientId)
    const holdMs = hub.holdLeft(batch.holdUntil)
    return json(res, 201, { batch: batch.id, holdUntil: batch.holdUntil, holdMs })
  }
  // The user asks the agent of an idle workstream for an update. 200 with the outcome, or 409
  // (not idle, finished) or 429 (nudged within the cooldown).
  if (parts[0] === "w" && parts[1] && parts[2] === "nudges" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    if (!isWorkstreamId(parts[1])) throw new HubError(`"${parts[1]}" is not a workstream id`)
    const body = await readJson(req)
    const clientId = body.id === undefined ? undefined : String(body.id)
    return json(res, 200, await hub.nudge(parts[1], clientId))
  }
  if (parts[0] === "batches" && parts[1] && parts[2] === "retry" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    hub.retry(parts[1])
    res.writeHead(202)
    res.end()
    return
  }
  if (parts[0] === "batches" && parts[1] && parts.length === 2) {
    if (req.method !== "DELETE") return json(res, 405, { error: "use DELETE" })
    hub.undoBatch(parts[1])
    res.writeHead(204)
    res.end()
    return
  }
  if (parts[0] !== "workstreams" || !parts[1] || !isWorkstreamId(parts[1])) {
    return json(res, 404, { error: "no such route" })
  }
  const id = parts[1]
  if (parts[2] === "threads" && parts[3] && parts.length === 4) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    const { resolved } = await readJson(req)
    if (typeof resolved !== "boolean") throw new HubError('"resolved" must be true or false')
    return json(res, 200, hub.setThreadResolved(id, parts[3], resolved))
  }
  // What the user has read, shared by every device.
  if (parts[2] === "reads" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    const request = parseReadRequest(await readJson(req, READS_LIMIT))
    if (!request) return json(res, 400, { error: "send action open, all, read or unread" })
    hub.markRead(id, request)
    res.writeHead(204)
    res.end()
    return
  }
  if (parts[2] === "leave" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    return json(res, 200, { archived: hub.tidy.leave(id) })
  }
  // The user's Snooze, Archive, End snooze, Restore and Undo.
  if (parts[2] === "shelf" && parts.length === 3) {
    if (req.method !== "POST") return json(res, 405, { error: "use POST" })
    const { action, until } = await readJson(req, 1024)
    hub.shelf.act(id, String(action), until)
    res.writeHead(204)
    res.end()
    return
  }
  if (req.method === "GET" && parts.length === 2) {
    await hub.checkSession(id)
    return json(res, 200, await hub.pageView(id))
  }
  if (req.method === "GET" && parts[2] === "archive" && parts[3] && parts.length === 4) {
    return json(res, 200, hub.archiveView(id, parts[3]))
  }
  if (req.method === "GET" && parts[2] === "assets" && parts[3]) {
    return asset(res, hub.assetPath(id, parts[3]))
  }
  return json(res, 404, { error: "no such route" })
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
  })
  createReadStream(path).pipe(res)
}

// Reports the page's height to the viewer (postMessage), so the frame fits its content.
const HEIGHT_REPORTER =
  '<script>new ResizeObserver(() => parent.postMessage({ statusHubHeight: Math.ceil(document.body.getBoundingClientRect().bottom) }, "*")).observe(document.body)</script>'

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
