import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { LIMITS } from "@status-hub/pages/limits"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// The limits as an agent meets them over MCP: an over-limit write is an error that points at the
// help topic; a long Markdown write succeeds and carries the warning in its text.
const SESSION = "ses_limits_test"

let server: Server
let fixture: ReturnType<typeof tempHub>
let client: Client

beforeAll(async () => {
  fixture = tempHub()
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: "/nonexistent",
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1",
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const port = (server.address() as { port: number }).port
  client = new Client({ name: "test-agent", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
})

afterAll(() => {
  void client.close()
  server.close()
  fixture.cleanup()
})

const call = (name: string, args: Record<string, unknown>) =>
  client.callTool({ name, arguments: args, _meta: { "ai.opencode/sessionID": SESSION } })

const text = (result: { content: unknown }) => (result.content as { text: string }[])[0]?.text ?? ""

describe("length limits over MCP", () => {
  test("an over-limit title is an error that names the limit and the help topic", async () => {
    const result = await call("create_workstream", { title: "a".repeat(LIMITS.title + 1) })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain(`the limit is ${LIMITS.title}`)
    expect(text(result)).toContain('See help with topic "limits".')
  })

  test("an over-limit note is an error that points at the help topic", async () => {
    await call("create_workstream", { title: "Notes" })
    const result = await call("notify", {
      workstream: "notes",
      text: "a".repeat(LIMITS.notification + 1),
    })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('See help with topic "limits".')
  })

  test("a long Markdown block is saved, and its result carries the warning", async () => {
    await call("create_workstream", { title: "Long page" })
    const result = await call("put_block", {
      workstream: "long-page",
      id: "body",
      mdx: "a".repeat(LIMITS.markdownChars + 1),
    })
    expect(result.isError).toBeFalsy()
    expect(text(result)).toContain("saved in long-page")
    expect(text(result)).toContain("Warning:")
    expect(text(result)).toContain("soft limit")
  })

  test("an over-limit decision is rejected with its block, line and the help topic", async () => {
    await call("create_workstream", { title: "Palette" })
    const mdx = `<Decision question="Palette?" by="you" at="2026-12-21T14:52" actedOn="https://example.test/pr/1">${"a".repeat(LIMITS.decisionAnswer + 1)}</Decision>`
    const result = await call("put_block", { workstream: "palette", id: "decision", mdx })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain(`block "decision"`)
    expect(text(result)).toContain(`the limit is ${LIMITS.decisionAnswer}`)
    expect(text(result)).toContain('See help with topic "limits".')
  })
})

describe("old blocks over MCP", () => {
  test("a write result asks about a block left unchanged", async () => {
    await call("create_workstream", { title: "Old" })
    await call("put_block", { workstream: "old", id: "intro", mdx: "Background" })
    for (let n = 0; n < 4; n++) {
      await call("put_block", { workstream: "old", id: "progress", mdx: `Round ${n}` })
    }
    const result = await call("notify", { workstream: "old", text: "Still going" })
    expect(text(result)).toContain('intro ("Background")')
  })
})

describe("page upkeep over MCP", () => {
  test("waiting on an empty page is an error that points at asking", async () => {
    await call("create_workstream", { title: "Idle" })
    const result = await call("set_state", { workstream: "idle", state: "waiting" })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('See help with topic "asking".')
  })
})
