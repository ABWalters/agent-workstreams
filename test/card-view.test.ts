import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { connectHost, type HostMessage } from "../src/ui/card-host.ts"
import { cardStateFor, replyFailure, type ToolResult } from "../src/ui/card-view.ts"
import { tempHub } from "./support.ts"

// The card must end in a drawn state for every result a card-carrying tool returns. Before this, a
// text-only or error result left it on "Waiting for the card…" for good.
const text = (value: string) => ({ type: "text", text: value })

describe("every result ends in a state the card can draw", () => {
  test("a text-only result (a saved block that is not interactive) shows its text", () => {
    const state = cardStateFor({
      type: "tool-result",
      result: { content: [text("Block progress (Markdown) saved in ship.")] },
    })
    expect(state).toEqual({ view: "text", text: "Block progress (Markdown) saved in ship." })
  })

  test("an error result shows its message as an error", () => {
    const state = cardStateFor({
      type: "tool-result",
      result: { content: [text('block "progress" line 3: import is not allowed')], isError: true },
    })
    expect(state).toEqual({
      view: "error",
      message: 'block "progress" line 3: import is not allowed',
    })
  })

  test("an empty result still ends in a state", () => {
    expect(cardStateFor({ type: "tool-result", result: {} })).toEqual({
      view: "text",
      text: "Done.",
    })
    expect(cardStateFor({ type: "tool-result", result: { isError: true } })).toEqual({
      view: "error",
      message: "The tool call failed.",
    })
  })

  test("structured card data is drawn as its card", () => {
    const workstream = { id: "ship", title: "Ship", state: "active" }
    const state = cardStateFor({
      type: "tool-result",
      result: {
        content: [text("ignored")],
        structuredContent: { view: "notify", workstream, notification: { at: "t", text: "hi" } },
      },
    })
    expect(state.view).toBe("notify")
  })

  test("structured data without the fields its view draws falls back to the text", () => {
    const state = cardStateFor({
      type: "tool-result",
      result: { content: [text("Saved.")], structuredContent: { view: "block" } },
    })
    expect(state).toEqual({ view: "text", text: "Saved." })
  })

  test("a cancelled tool shows the reason, or a default", () => {
    expect(cardStateFor({ type: "tool-cancelled", reason: "user stopped it" })).toEqual({
      view: "cancelled",
      reason: "user stopped it",
    })
    expect(cardStateFor({ type: "tool-cancelled" })).toEqual({
      view: "cancelled",
      reason: "The tool call was cancelled.",
    })
  })
})

describe("the real tools that carry the card", () => {
  let server: Server
  let client: Client
  const meta = { "ai.opencode/sessionID": "ses_card_view" }
  const fixture = tempHub()

  beforeAll(async () => {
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
    client = new Client({ name: "card-view-test", version: "1.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
  })

  afterAll(async () => {
    await client.close()
    server.close()
    fixture.cleanup()
  })

  // The tool result as the host hands it to the card: the same CallToolResult fields.
  const asCard = async (name: string, args: Record<string, unknown>): Promise<ToolResult> =>
    (await client.callTool({ name, arguments: args, _meta: meta })) as ToolResult

  test("put_block: a plain block, an invalid block and an Ask each end in a drawn state", async () => {
    await client.callTool({ name: "create_workstream", arguments: { title: "Ship" }, _meta: meta })

    const plain = await asCard("put_block", { workstream: "ship", id: "progress", mdx: "Hi" })
    expect(cardStateFor({ type: "tool-result", result: plain }).view).toBe("text")

    const bad = await asCard("put_block", {
      workstream: "ship",
      id: "broken",
      mdx: "Hi\n\nimport x from 'y'",
    })
    expect(cardStateFor({ type: "tool-result", result: bad }).view).toBe("error")

    const asked = await asCard("put_block", {
      workstream: "ship",
      id: "decide",
      mdx: `<Ask question="Which?">\n  <Option id="a">A</Option>\n  <Option id="b">B</Option>\n</Ask>`,
    })
    expect(cardStateFor({ type: "tool-result", result: asked }).view).toBe("block")
  })

  test("notify and finish_workstream end in their cards", async () => {
    const note = await asCard("notify", { workstream: "ship", text: "Halfway." })
    expect(cardStateFor({ type: "tool-result", result: note }).view).toBe("notify")
    const done = await asCard("finish_workstream", { workstream: "ship", summary: "Shipped." })
    expect(cardStateFor({ type: "tool-result", result: done }).view).toBe("finished")
  })
})

describe("the host handshake", () => {
  function fakeHost() {
    const posted: {
      jsonrpc?: string
      id?: number | string
      method?: string
      params?: unknown
      result?: unknown
    }[] = []
    const events: unknown[] = []
    const host = connectHost(
      (event) => events.push(event),
      (message) => posted.push(message),
    )
    return { host, posted, events }
  }

  test("the card initializes first and sends initialized only after the host answers", async () => {
    const { host, posted } = fakeHost()
    expect(posted).toHaveLength(1)
    expect(posted[0]).toMatchObject({
      jsonrpc: "2.0",
      method: "ui/initialize",
      params: { protocolVersion: "2026-01-26" },
    })
    const initId = posted[0]?.id
    expect(posted.some((m) => m.method === "ui/notifications/initialized")).toBe(false)

    host.receive({ jsonrpc: "2.0", id: initId, result: { hostCapabilities: {} } } as HostMessage)
    await Promise.resolve()
    expect(posted.at(-1)).toMatchObject({ method: "ui/notifications/initialized" })
  })

  test("tool results and cancellations reach the card; teardown is answered", () => {
    const { host, posted, events } = fakeHost()
    host.receive({
      jsonrpc: "2.0",
      method: "ui/notifications/tool-result",
      params: { content: [text("Saved.")] },
    })
    host.receive({
      jsonrpc: "2.0",
      method: "ui/notifications/tool-cancelled",
      params: { reason: "stopped" },
    })
    host.receive({
      jsonrpc: "2.0",
      id: 77,
      method: "ui/resource-teardown",
      params: { reason: "closing" },
    })
    expect(events).toEqual([
      { type: "tool-result", result: { content: [text("Saved.")] } },
      { type: "tool-cancelled", reason: "stopped" },
    ])
    expect(posted.at(-1)).toEqual({ jsonrpc: "2.0", id: 77, result: {} })
  })

  test("a call's answer resolves it, and an error rejects it", async () => {
    const { host, posted } = fakeHost()
    const ok = host.call("tools/call", { name: "respond_from_card", arguments: {} })
    const id = posted.at(-1)?.id
    host.receive({ jsonrpc: "2.0", id, result: { content: [] } } as HostMessage)
    await expect(ok).resolves.toEqual({ content: [] })

    const failed = host.call("tools/call", { name: "respond_from_card", arguments: {} })
    host.receive({
      jsonrpc: "2.0",
      id: posted.at(-1)?.id,
      error: { code: -32000, message: "no" },
    } as HostMessage)
    await expect(failed).rejects.toThrow(/no/)
  })
})

// A failed answer must say why on the card; a recorded one must not show a failure.
describe("a card answer's outcome", () => {
  test("a tool error shows its message, and a success shows none", () => {
    const failed: ToolResult = {
      isError: true,
      content: [text('block "decide" changed after you answered it; reload the page')],
    }
    expect(replyFailure(failed)).toMatch(/changed after you answered/)
    expect(replyFailure({ content: [text("ok")] } as ToolResult)).toBeNull()
  })
})
