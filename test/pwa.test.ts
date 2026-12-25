import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer, request, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// What a phone's browser sees when the hub sits behind an HTTPS front:
// the proxy forwards the request with the public name as Host and no port, and the page's Origin
// is https://<name>.
const PROXY_NAME = "hub.example.test"
let server: Server
let port: number
let cleanup: () => void
let viewerDir: string

beforeAll(async () => {
  const fixture = tempHub()
  cleanup = fixture.cleanup
  viewerDir = mkdtempSync(join(tmpdir(), "threadwrangler-pwa-"))
  writeFileSync(join(viewerDir, "index.html"), "<!doctype html><title>hub</title>")
  writeFileSync(join(viewerDir, "sw.js"), "// worker")
  writeFileSync(join(viewerDir, "manifest.webmanifest"), "{}")
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir,
      allowed: allowedHosts("127.0.0.1", [PROXY_NAME]),
      publicUrl: `https://${PROXY_NAME}`,
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  port = (server.address() as { port: number }).port
})

afterAll(() => {
  server.close()
  cleanup()
  rmSync(viewerDir, { recursive: true, force: true })
})

function send(path: string, headers: Record<string, string>, method = "GET", body?: string) {
  return new Promise<{ status: number; headers: Record<string, unknown>; text: string }>(
    (resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
        const chunks: Buffer[] = []
        res.on("data", (c: Buffer) => chunks.push(c))
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            text: Buffer.concat(chunks).toString("utf8"),
          }),
        )
      })
      req.on("error", reject)
      req.end(body)
    },
  )
}

describe("the hub behind an HTTPS name", () => {
  test("a page, a read and a JSON write pass with the name as Host and Origin", async () => {
    const headers = { host: PROXY_NAME, origin: `https://${PROXY_NAME}` }
    expect((await send("/", headers)).status).toBe(200)
    expect((await send("/api/home", headers)).status).toBe(200)
    const write = await send(
      "/api/threads/nope/batches",
      { ...headers, "content-type": "application/json" },
      "POST",
      "{}",
    )
    expect(write.status).not.toBe(403)
  })

  test("a name that is not in THREADWRANGLER_ALLOWED_HOSTS is refused, with the fix in the error", async () => {
    const res = await send("/", { host: "other.example.test" })
    expect(res.status).toBe(403)
    expect(res.text).toContain("THREADWRANGLER_ALLOWED_HOSTS")
  })
})

describe("home-screen app files", () => {
  test("the manifest has its own type, and the worker and entry page are always revalidated", async () => {
    const headers = { host: PROXY_NAME }
    const manifest = await send("/manifest.webmanifest", headers)
    expect(manifest.headers["content-type"]).toBe("application/manifest+json")
    expect((await send("/sw.js", headers)).headers["cache-control"]).toBe("no-cache")
    expect((await send("/", headers)).headers["cache-control"]).toBe("no-cache")
  })
})
