import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer, request, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts, hostName, parseHostList, VIEWER_CSP } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// The hub is reached over real HTTP with chosen Host and Origin headers, as a browser or a
// DNS-rebinding attacker would send them.
const EXTRA_HOST = "hub.internal.example"
let server: Server
let port: number
let cleanup: () => void
let viewerDir: string

beforeAll(async () => {
  const fixture = tempHub()
  cleanup = fixture.cleanup
  viewerDir = mkdtempSync(join(tmpdir(), "threadwrangler-viewer-"))
  writeFileSync(join(viewerDir, "index.html"), "<!doctype html><title>hub</title>")
  const allowed = allowedHosts("127.0.0.1", [EXTRA_HOST])
  server = createServer(
    createHandler({ hub: fixture.hub, viewerDir, allowed, publicUrl: `http://127.0.0.1:0` }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  port = (server.address() as { port: number }).port
})

afterAll(() => {
  server.close()
  cleanup()
  rmSync(viewerDir, { recursive: true, force: true })
})

type Sent = { status: number; headers: Record<string, string | string[] | undefined>; text: string }

function send(
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<Sent> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path, method: options.method ?? "GET", headers: options.headers },
      (res) => {
        const chunks: Buffer[] = []
        res.on("data", (c: Buffer) => chunks.push(c))
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            text: Buffer.concat(chunks).toString("utf8"),
          }),
        )
      },
    )
    req.on("error", reject)
    req.end(options.body)
  })
}

const JSON_HEADERS = { "content-type": "application/json" }

describe("who may reach the hub", () => {
  test("a Host that is not a name the hub answers to is refused (DNS rebinding)", async () => {
    const res = await send("/api/home", { headers: { host: "attacker.example:8780" } })
    expect(res.status).toBe(403)
    expect(res.text).toContain("THREADWRANGLER_ALLOWED_HOSTS")
  })

  test("loopback names are allowed, and an extra name from the environment list is allowed", async () => {
    expect((await send("/api/home", { headers: { host: `localhost:${port}` } })).status).toBe(200)
    expect((await send("/api/home", { headers: { host: `[::1]:${port}` } })).status).toBe(200)
    expect((await send("/api/home", { headers: { host: `${EXTRA_HOST}:${port}` } })).status).toBe(
      200,
    )
  })

  test("a page from another site may not read the hub, but the hub's own origin may", async () => {
    const other = await send("/api/home", {
      headers: { host: `127.0.0.1:${port}`, origin: "https://evil.example" },
    })
    expect(other.status).toBe(403)
    const nullOrigin = await send("/events", { headers: { origin: "null" } })
    expect(nullOrigin.status).toBe(403)
    const own = await send("/api/home", {
      headers: { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` },
    })
    expect(own.status).toBe(200)
  })

  test("a write must be JSON: a form-style post is refused before it reaches the hub", async () => {
    const form = await send("/api/threads/anything/batches", {
      method: "POST",
      headers: { host: `127.0.0.1:${port}`, "content-type": "application/x-www-form-urlencoded" },
      body: "items=%5B%5D",
    })
    expect(form.status).toBe(415)
    const json = await send("/api/threads/anything/batches", {
      method: "POST",
      headers: { host: `127.0.0.1:${port}`, ...JSON_HEADERS },
      body: JSON.stringify({ items: [{ kind: "reply", text: "hi" }] }),
    })
    expect(json.status).toBe(404)
  })

  test("an MCP client with no Origin header still connects and calls tools", async () => {
    const client = new Client({ name: "guard-test", version: "1.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
    const result = await client.callTool({ name: "list_threads", arguments: {} })
    expect(result.isError).toBeFalsy()
    await client.close()
  })

  test("an MCP post from a browser origin is refused", async () => {
    const res = await send("/mcp", {
      method: "POST",
      headers: {
        host: `127.0.0.1:${port}`,
        origin: "https://evil.example",
        ...JSON_HEADERS,
        accept: "application/json, text/event-stream",
      },
      body: "{}",
    })
    expect(res.status).toBe(403)
  })

  test("the viewer is served with a CSP that allows its own scripts only", async () => {
    const res = await send("/", { headers: { host: `127.0.0.1:${port}` } })
    expect(res.status).toBe(200)
    expect(res.headers["content-security-policy"]).toBe(VIEWER_CSP)
    expect(VIEWER_CSP).toContain("script-src 'self'")
    expect(VIEWER_CSP).not.toMatch(/script-src[^;]*unsafe-inline/)
  })
})

describe("the guard's rules", () => {
  test("host names: brackets, ports and case are normalised", () => {
    expect(hostName("[::1]:8780")).toBe("::1")
    expect(hostName("LocalHost:8780")).toBe("localhost")
    expect(hostName("::1")).toBe("::1")
    expect(hostName("hub.example.")).toBe("hub.example")
  })

  test("a wildcard bind adds no name; a specific bind adds its own", () => {
    expect(allowedHosts("0.0.0.0").has("0.0.0.0")).toBe(false)
    expect(allowedHosts("192.0.2.7").has("192.0.2.7")).toBe(true)
    expect(parseHostList(" a.test, ,b.test ")).toEqual(["a.test", "b.test"])
  })
})
