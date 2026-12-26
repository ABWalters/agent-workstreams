// The `answers` event over the real protocol: the SDK's own client subscribes, by poll and by push,
// to a hub served by the real handler.
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { EventsClientExtension } from "@modelcontextprotocol/client/ext/events"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen } from "./support.ts"

const ask = `<Ask question="Which path?"><Option id="a">A</Option><Option id="b">B</Option></Ask>`
const HOLD = 200

let root: string
let hub: Hub
let server: Server
let base: string
const open: Client[] = []

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "threadwrangler-events-"))
  hub = new Hub(new Store(root), async () => ({ delivered: true }), {
    holdMs: HOLD,
    wakeFallback: false,
  })
  server = createServer(
    createHandler({
      hub,
      viewerDir: "/nonexistent",
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1",
      eventTiming: { checkMs: 100, pollMs: 100 },
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

afterEach(async () => {
  await Promise.all(open.splice(0).map((c) => c.close().catch(() => {})))
})

afterAll(() => {
  server.closeAllConnections()
  server.close()
  rmSync(root, { recursive: true, force: true })
})

async function subscriber(
  delivery: "poll" | "push",
  args: Record<string, unknown>,
  cursor?: string,
) {
  const events = new EventsClientExtension({ pollIntervalFloorMs: 50 })
  const client = new Client(
    { name: "test-agent", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" }, extensions: [events] },
  )
  open.push(client)
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
  const subscription = await events.subscribe<{ thread: string; batch: number; count: number }>({
    name: "answers",
    arguments: args,
    delivery,
    ...(cursor ? { cursor } : {}),
  })
  return { client, subscription }
}

function thread(id: string) {
  hub.create({ title: id, id, owner: null })
  hub.putBlock(id, "decide", ask)
}

describe("answers events", () => {
  for (const delivery of ["poll", "push"] as const) {
    test(`a batch reaches a ${delivery} subscriber after its hold, with ids only`, async () => {
      const id = `deliver-${delivery}`
      thread(id)
      const { subscription } = await subscriber(delivery, { thread: id })
      submitSeen(hub, id, [{ kind: "comment", block: "decide", text: "secret words" }])
      const next = await subscription[Symbol.asyncIterator]().next()
      expect(next.value?.data).toEqual({ thread: id, batch: 1, count: 1 })
      expect(JSON.stringify(next.value)).not.toContain("secret words")
      await subscription.cancel()
    })
  }

  test("an undone batch is never announced, and numbers go on after it", async () => {
    const id = "undo-inside"
    thread(id)
    const { subscription } = await subscriber("poll", { thread: id })
    const undone = submitSeen(hub, id, [{ kind: "comment", block: "decide", text: "oops" }])
    hub.undoBatch(undone.id)
    submitSeen(hub, id, [{ kind: "comment", block: "decide", text: "kept" }])
    const next = await subscription[Symbol.asyncIterator]().next()
    expect(next.value?.data.batch).toBe(2)
    await subscription.cancel()
  })

  test("a subscriber that comes back with its cursor hears only what it missed", async () => {
    const id = "resume"
    thread(id)
    const first = await subscriber("poll", { thread: id })
    submitSeen(hub, id, [{ kind: "comment", block: "decide", text: "one" }])
    const iterator = first.subscription[Symbol.asyncIterator]()
    expect((await iterator.next()).value?.data.batch).toBe(1)
    // The client moves its cursor past an event once the reader asks for the next one.
    await Promise.race([iterator.next(), Bun.sleep(1500)])
    const cursor = first.subscription.cursor ?? ""
    expect(cursor).toBe("1")
    await first.subscription.cancel()

    submitSeen(hub, id, [{ kind: "comment", block: "decide", text: "two" }])
    await Bun.sleep(HOLD + 100)
    const second = await subscriber("poll", { thread: id }, cursor)
    const missed = await second.subscription[Symbol.asyncIterator]().next()
    expect(missed.value?.data.batch).toBe(2)
    await second.subscription.cancel()
  })

  for (const delivery of ["poll", "push"] as const) {
    test(`a reply to a finished thread reaches the ${delivery} subscriber that stayed`, async () => {
      const id = `reopen-${delivery}`
      thread(id)
      const { subscription } = await subscriber(delivery, { thread: id })
      hub.finish(id)
      await Bun.sleep(300)
      submitSeen(hub, id, [{ kind: "reply", text: "one more thing" }])
      const next = await subscription[Symbol.asyncIterator]().next()
      expect(next.value?.data).toMatchObject({ thread: id, count: 1 })
      expect(next.value?.data).toMatchObject({ text: expect.stringContaining("reopened it") })
      await subscription.cancel()
    })
  }
})

describe("the guard lets event requests through", () => {
  const poll = (headers: Record<string, string>) =>
    fetch(`${base}/mcp`, {
      method: "POST",
      headers: { accept: "application/json, text/event-stream", ...headers },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "events/poll",
        params: { name: "answers", arguments: { thread: "nope" } },
      }),
    })

  test("an event request is judged on Host, Origin and JSON like any other write", async () => {
    expect((await poll({ "content-type": "text/plain" })).status).toBe(415)
    expect(
      (await poll({ "content-type": "application/json", origin: "https://evil.example" })).status,
    ).toBe(403)
    const ok = await poll({ "content-type": "application/json" })
    expect(ok.status).not.toBe(403)
    expect(ok.status).not.toBe(415)
  })
})

describe("telling the agent how to listen", () => {
  test("create_thread returns the subscription, with the caller's session when it has one", async () => {
    const client = new Client({ name: "test-agent", version: "1.0.0" })
    open.push(client)
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
    const created = await client.callTool({
      name: "create_thread",
      arguments: { title: "Hints", id: "hints" },
      _meta: { "ai.opencode/sessionID": "ses_hint" },
    })
    const result = JSON.parse((created.content as { text: string }[])[0]?.text ?? "{}")
    expect(result.listen.event).toBe("answers")
    expect(result.listen.arguments).toEqual({ thread: "hints", session: "ses_hint" })
    expect(result.listen.how).toContain("tools.automation.create")
    expect(result.listen.how).toContain("McpEvents")
    expect(client.getInstructions()).toContain('"answers" event')
    const help = await client.callTool({ name: "help", arguments: { topics: ["listening"] } })
    expect((help.content as { text: string }[])[0]?.text).toContain("exactly one subscriber")
  })
})
