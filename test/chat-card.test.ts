// The chat card, end to end: the real tools over MCP, and the view's own script run against a fake
// MCP Apps host.
import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { Window } from "happy-dom"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { submitSeen, tempHub } from "./support.ts"

const URL_BASE = "http://127.0.0.1"
const ask = (q: string) => `<Ask question="${q}">
  <Option id="a">A</Option>
  <Option id="b">B</Option>
</Ask>`
const action = `<ActionRequired label="Merge it">Please merge.</ActionRequired>`

let server: Server
let client: Client
const fixture = tempHub()

beforeAll(async () => {
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: "/nonexistent",
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: URL_BASE,
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const port = (server.address() as { port: number }).port
  client = new Client({ name: "card-test", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
})

afterAll(async () => {
  await client.close()
  server.close()
  fixture.cleanup()
})

const call = (name: string, args: Record<string, unknown>) =>
  client.callTool({ name, arguments: args, _meta: { "ai.opencode/sessionID": "ses_card" } })
const cardOf = async (name: string, args: Record<string, unknown>) => {
  const result = await call(name, args)
  expect(result.structuredContent).toBeUndefined()
  return result._meta?.["threadwrangler/card"]
}

describe("which calls show a card", () => {
  test("only the tools that can need the user declare the view", async () => {
    const { tools } = await client.listTools()
    const withView = tools.filter((t) => t._meta?.ui).map((t) => t.name)
    expect(withView.sort()).toEqual(["finish_thread", "put_block", "put_blocks"])
    const resource = await client.readResource({ uri: "ui://threadwrangler/card" })
    expect(resource.contents[0]?.mimeType).toBe("text/html;profile=mcp-app")
  })

  test("a new question or action shows everything waiting; other writes show nothing", async () => {
    await call("create_thread", { title: "Ship" })
    const at = { thread: "ship" }
    expect(await cardOf("put_block", { ...at, id: "progress", mdx: "Hi" })).toBeUndefined()
    expect(await cardOf("put_block", { ...at, id: "q", mdx: ask("Which?") })).toMatchObject({
      kind: "waiting",
      title: "Ship",
      questions: 1,
      actions: 0,
      first: "Which?",
      kinds: ["q"],
      newBlocks: 0,
      messages: 0,
      url: `${URL_BASE}/thread/ship`,
    })
    expect(await cardOf("put_block", { ...at, id: "q", mdx: ask("Which?") })).toBeUndefined()
    expect(await cardOf("put_block", { ...at, id: "q", mdx: ask("Which now?") })).toBeDefined()
    const more = await cardOf("put_blocks", {
      ...at,
      blocks: [{ id: "merge", mdx: action }],
    })
    expect(more).toMatchObject({ questions: 1, actions: 1, first: "Which now?", kinds: ["q", "t"] })

    fixture.hub.markRead("ship", { action: "open" })
    const after = await cardOf("put_block", { ...at, id: "r", mdx: ask("Where?") })
    expect(after).toMatchObject({ newBlocks: 1 })
    await call("remove_block", { ...at, id: "r" })

    submitSeen(fixture.hub, "ship", [{ kind: "answer", block: "q", choice: ["a"] }])
    expect(await cardOf("put_block", { ...at, id: "progress", mdx: "More" })).toBeUndefined()

    expect(await cardOf("finish_thread", at)).toMatchObject({ kind: "finished", title: "Ship" })
  })

  test("the view carries its own typefaces", async () => {
    const [view] = (await client.readResource({ uri: "ui://threadwrangler/card" })).contents
    const html = (view as { text: string }).text
    expect(html).not.toMatch(/__SERIF__|__SANS__/)
    expect(html).not.toMatch(/https?:\/\//)
  })
})

type Message = { id?: number; method?: string; params?: Record<string, unknown> }

async function mount(hostContext: object, openReply: object = { result: {} }) {
  const html = await Bun.file(new URL("../packages/mcp/src/card.html", import.meta.url)).text()
  const window = new Window()
  const posted: Message[] = []
  const send = (data: object) =>
    window.dispatchEvent(
      Object.assign(new window.Event("message"), { data: { jsonrpc: "2.0", ...data } }),
    )
  window.parent.postMessage = (message: Message) => {
    posted.push(message)
    queueMicrotask(() => {
      if (message.method === "ui/initialize") send({ id: message.id, result: { hostContext } })
      if (message.method === "ui/open-link") send({ id: message.id, ...openReply })
    })
  }
  const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1] as string
  window.document.write(html.replace(/<script>[\s\S]*<\/script>/, ""))
  new Function("window", "document", "ResizeObserver", script)(
    window,
    window.document,
    window.ResizeObserver,
  )
  await Bun.sleep(1)
  const show = (card: object | undefined) =>
    send({
      method: "ui/notifications/tool-result",
      params: card ? { _meta: { "threadwrangler/card": card } } : {},
    })
  const byId = (id: string) => window.document.getElementById(id) as unknown as HTMLElement
  return { window, posted, send, show, byId }
}

const base = {
  title: "Ship",
  url: `${URL_BASE}/thread/s`,
  mix: { core: "cobalt", sweep: "sky", glint: "coral", angle: 40 },
}
const waiting = {
  ...base,
  kind: "waiting",
  questions: 2,
  actions: 1,
  messages: 0,
  first: "Which?",
  kinds: ["q", "q", "t"],
  newBlocks: 4,
}
const finished = {
  ...base,
  kind: "finished",
  summary: "It shipped.",
  createdAt: "2020-03-04T10:00:00",
  finishedAt: "2020-03-04T13:10:00",
}

describe("the view", () => {
  const moons = (view: Awaited<ReturnType<typeof mount>>) =>
    [...view.window.document.querySelectorAll(".moon")].map((m) => m.getAttribute("data-kind"))

  test("follows the host theme, says what waits and opens the page through the host", async () => {
    const view = await mount({ theme: "dark" })
    view.show(waiting)
    expect(view.window.document.documentElement.getAttribute("data-theme")).toBe("dark")
    expect(view.byId("root").hidden).toBe(false)
    expect(view.byId("badge").textContent).toBe("3 need you")
    expect(view.byId("what").textContent).toBe("Which?")
    expect(view.byId("meta").textContent).toBe("and 1 more question, 1 task; 4 new blocks")
    expect(moons(view)).toEqual(["q", "q", "t"])
    view.byId("open").click()
    const opens = view.posted.filter((m) => m.method === "ui/open-link")
    expect(opens.map((m) => m.params)).toEqual([{ url: waiting.url }])
    view.send({ method: "ui/notifications/host-context-changed", params: { theme: "light" } })
    expect(view.window.document.documentElement.getAttribute("data-theme")).toBe("light")
  })

  test("one item needs no rest words, and many items stop at eight moons", async () => {
    const view = await mount({})
    view.show({ ...waiting, questions: 1, actions: 0, kinds: ["q"], newBlocks: 0 })
    expect(view.byId("badge").textContent).toBe("1 needs you")
    expect(view.byId("meta").textContent).toBe("")
    view.show({ ...waiting, questions: 9, actions: 3, kinds: Array(12).fill("q") })
    expect(view.byId("badge").textContent).toBe("12 need you")
    expect(moons(view)).toHaveLength(8)
  })

  test("a finished card says so, with the summary and how long it took", async () => {
    const view = await mount({})
    view.show(finished)
    expect(view.byId("badge").hidden).toBe(true)
    expect(view.byId("what").textContent).toBe("Finished.")
    expect(view.byId("summary").textContent).toBe("It shipped.")
    expect(view.byId("meta").textContent).toContain("took 3 h 10 min")
    expect(moons(view)).toEqual([])
  })

  test("a result with nothing to show stays hidden and reports zero height", async () => {
    const view = await mount({ theme: "light" })
    view.show(undefined)
    expect(view.byId("root").hidden).toBe(true)
    const sizes = view.posted.filter((m) => m.method === "ui/notifications/size-changed")
    expect(sizes.at(-1)?.params?.height).toBe(0)
  })

  test.each([{ error: { code: 1 } }, { result: { isError: true } }])(
    "shows the address when the host will not open it: %o",
    async (refusal) => {
      const view = await mount({}, refusal)
      view.show(finished)
      view.byId("open").click()
      await Bun.sleep(1)
      expect(view.byId("meta").textContent).toBe(base.url)
    },
  )
})
