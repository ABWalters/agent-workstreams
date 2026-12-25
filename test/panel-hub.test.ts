// How an agent gets the panel's address, and how the panel learns which session it shows.
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

let server: Server
let client: Client
let base = ""
const fixture = tempHub({ delivered: true }, 60_000, async (s) => (s === "ses_sub" ? "ses_a" : s))

beforeAll(async () => {
  const viewerDir = mkdtempSync(join(tmpdir(), "threadwrangler-panel-"))
  writeFileSync(join(viewerDir, "index.html"), '<html lang="en"></html>')
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir,
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://hub.test:8780",
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  client = new Client({ name: "panel-test", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
})
afterAll(async () => {
  await client.close()
  server.close()
  fixture.cleanup()
})

const call = async (session?: string) => {
  const result = await client.callTool({
    name: "panel_url",
    arguments: {},
    ...(session ? { _meta: { "ai.opencode/sessionID": session } } : {}),
  })
  const text = (result.content as { text: string }[])[0]?.text ?? ""
  return { text, isError: result.isError }
}

describe("the side panel's address", () => {
  test("a subagent gets its main chat's panel, which the hub then knows", async () => {
    expect((await fetch(`${base}/api/sessions/ses_a`)).status).toBe(404)
    expect((await call("ses_sub")).text).toContain("http://hub.test:8780/panel?to=ses_a")
    const found = await fetch(`${base}/api/sessions/ses_sub`)
    expect(await found.json()).toMatchObject({ id: "ses_a" })
  })

  test("without a session id there is no panel", async () => {
    expect((await call()).isError).toBe(true)
  })

  test("the panel's entry page is marked, so it can follow a dark system from the start", async () => {
    expect(await (await fetch(`${base}/panel?to=ses_a`)).text()).toContain('class="panel"')
    expect(await (await fetch(`${base}/`)).text()).not.toContain('class="panel"')
  })
})
