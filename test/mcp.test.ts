import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import type { ToolCall } from "../packages/mcp/src/tool-log.ts"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

const SESSION = "ses_owner_test"
const ask = `<Ask question="Which path?">
  <Option id="a" recommended>Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

let server: Server
let cleanup: () => void
let fixture: ReturnType<typeof tempHub>
let client: Client
let base: string
const logged: ToolCall[] = []

beforeAll(async () => {
  fixture = tempHub()
  cleanup = fixture.cleanup
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: "/nonexistent",
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1",
      toolLog: (entry) => logged.push(entry),
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const port = (server.address() as { port: number }).port
  base = `http://127.0.0.1:${port}`
  client = new Client({ name: "test-agent", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
})

afterAll(() => {
  void client.close()
  server.close()
  cleanup()
})

const call = (name: string, args: Record<string, unknown>) =>
  client.callTool({ name, arguments: args, _meta: { "ai.opencode/sessionID": SESSION } })

const text = (result: { content: unknown }) => (result.content as { text: string }[])[0]?.text ?? ""

describe("threadwrangler over MCP", () => {
  test("create, put an Ask, reject bad MDX, answer over HTTP, and read the answer back", async () => {
    const created = await call("create_thread", { title: "Path choice" })
    expect(text(created)).toContain('"owner": "ses_owner_test"')

    await call("put_block", { thread: "path-choice", id: "decision", mdx: ask })

    const bad = await call("put_block", {
      thread: "path-choice",
      id: "progress",
      mdx: "Hi\n\nimport x from 'y'",
    })
    expect(bad.isError).toBe(true)
    expect(text(bad)).toContain('block "progress" line 3')

    await call("get_page", { thread: "path-choice" })
    await call("notify", { thread: "path-choice", text: "秘" })
    expect(logged.map((c) => [c.tool, c.thread, c.ok])).toEqual([
      ["create_thread", "path-choice", true],
      ["put_block", "path-choice", true],
      ["put_block", "path-choice", false],
      ["get_page", "path-choice", true],
      ["notify", "path-choice", true],
    ])
    expect(logged.every((c) => c.session === SESSION)).toBe(true)
    expect(JSON.stringify(logged)).not.toContain("Which path")
    expect(JSON.stringify(logged)).not.toContain("import x")
    expect(JSON.stringify(logged)).not.toContain("秘")

    const submitted = await fetch(`${base}/api/threads/path-choice/batches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            kind: "answer",
            block: "decision",
            choice: ["b"],
            fingerprint: fixture.hub.view("path-choice").blocks.find((b) => b.id === "decision")
              ?.fingerprint,
          },
        ],
      }),
    })
    expect(submitted.status).toBe(201)
    const { batch, holdUntil } = (await submitted.json()) as { batch: string; holdUntil: string }
    expect(Date.parse(holdUntil)).toBeGreaterThan(Date.now())

    const undone = await fetch(`${base}/api/batches/${batch}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
    })
    expect(undone.status).toBe(204)
    expect(fixture.woken).toHaveLength(0)

    const again = await fetch(`${base}/api/threads/path-choice/batches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            kind: "answer",
            block: "decision",
            choice: ["b"],
            fingerprint: fixture.hub.view("path-choice").blocks.find((b) => b.id === "decision")
              ?.fingerprint,
          },
        ],
      }),
    })
    const sent = (await again.json()) as { batch: string }
    await fixture.hub.flushHeld()
    expect(fixture.woken).toEqual([
      { session: SESSION, text: expect.stringContaining('Answer to "Which path?"') },
    ])
    const late = await fetch(`${base}/api/batches/${sent.batch}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
    })
    expect(late.status).toBe(409)

    const rejected = await fetch(`${base}/api/threads/path-choice/batches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: [
          {
            kind: "answer",
            block: "decision",
            choice: ["z"],
            fingerprint: fixture.hub.view("path-choice").blocks.find((b) => b.id === "decision")
              ?.fingerprint,
          },
        ],
      }),
    })
    expect(rejected.status).toBe(400)
    expect(await rejected.json()).toMatchObject({ items: [{ index: 0 }] })

    const responses = JSON.parse(text(await call("get_responses", { thread: "path-choice" })))
    expect(responses.responses).toHaveLength(1)
    expect(responses.responses[0]).toMatchObject({
      kind: "answer",
      block: "decision",
      choice: ["b"],
      batch: sent.batch,
    })
  })

  test("a put_block reply carries the title check once, after twenty removals", async () => {
    await call("create_thread", { title: "Title check" })
    for (let i = 0; i < 20; i++) {
      await call("put_block", { thread: "title-check", id: `note-${i}`, mdx: `Note ${i}.` })
      await call("remove_block", { thread: "title-check", id: `note-${i}` })
    }
    const check = "Rename it, or start a new one?"

    const first = await call("put_block", {
      thread: "title-check",
      id: "progress",
      mdx: "Working.",
    })
    expect(text(first)).toContain(check)
    const second = await call("put_block", { thread: "title-check", id: "progress", mdx: "Still." })
    expect(text(second)).not.toContain(check)
  })
})
