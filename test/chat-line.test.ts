// The chat line, end to end: the real tools over MCP, and the view's own script run against a fake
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
  client = new Client({ name: "line-test", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
})

afterAll(async () => {
  await client.close()
  server.close()
  fixture.cleanup()
})

const call = (name: string, args: Record<string, unknown>) =>
  client.callTool({ name, arguments: args, _meta: { "ai.opencode/sessionID": "ses_line" } })
const lineOf = async (name: string, args: Record<string, unknown>) => {
  const result = await call(name, args)
  expect(result.structuredContent).toBeUndefined()
  return result._meta?.["status-hub/line"]
}

describe("which calls show a line", () => {
  test("only the tools that can need the user declare the view", async () => {
    const { tools } = await client.listTools()
    const withView = tools.filter((t) => t._meta?.ui).map((t) => t.name)
    expect(withView.sort()).toEqual(["finish_workstream", "put_block", "put_blocks"])
    const resource = await client.readResource({ uri: "ui://status-hub/card" })
    expect(resource.contents[0]?.mimeType).toBe("text/html;profile=mcp-app")
  })

  test("a new question or action shows everything waiting; other writes show nothing", async () => {
    await call("create_workstream", { title: "Ship" })
    const at = { workstream: "ship" }
    expect(await lineOf("put_block", { ...at, id: "progress", mdx: "Hi" })).toBeUndefined()
    expect(await lineOf("put_block", { ...at, id: "q", mdx: ask("Which?") })).toEqual({
      kind: "waiting",
      title: "Ship",
      questions: 1,
      actions: 0,
      url: `${URL_BASE}/w/ship`,
    })
    expect(await lineOf("put_block", { ...at, id: "q", mdx: ask("Which?") })).toBeUndefined()
    expect(await lineOf("put_block", { ...at, id: "q", mdx: ask("Which now?") })).toBeDefined()
    const more = await lineOf("put_blocks", {
      ...at,
      blocks: [{ id: "merge", mdx: action }],
    })
    expect(more).toMatchObject({ questions: 1, actions: 1 })

    submitSeen(fixture.hub, "ship", [{ kind: "answer", block: "q", choice: ["a"] }])
    expect(await lineOf("put_block", { ...at, id: "progress", mdx: "More" })).toBeUndefined()

    expect(await lineOf("finish_workstream", at)).toMatchObject({ kind: "finished", title: "Ship" })
  })
})

type Message = { id?: number; method?: string; params?: Record<string, unknown> }

async function mount(hostContext: object, openReply: object = { result: {} }) {
  const html = await Bun.file(new URL("../src/mcp/line.html", import.meta.url)).text()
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
  const show = (line: object | undefined) =>
    send({
      method: "ui/notifications/tool-result",
      params: line ? { _meta: { "status-hub/line": line } } : {},
    })
  const byId = (id: string) => window.document.getElementById(id) as unknown as HTMLElement
  return { window, posted, send, show, byId }
}

const waiting = { kind: "waiting", title: "Ship", questions: 2, actions: 1, url: `${URL_BASE}/w/s` }

describe("the view", () => {
  test("follows the host theme, draws the counts and opens the page through the host", async () => {
    const view = await mount({ theme: "dark" })
    view.show(waiting)
    expect(view.window.document.documentElement.getAttribute("data-theme")).toBe("dark")
    expect(view.byId("line").hidden).toBe(false)
    expect(view.byId("counts").textContent).toBe("2 questions, 1 action needed")
    view.byId("open").click()
    expect(view.posted.at(-1)).toMatchObject({
      method: "ui/open-link",
      params: { url: waiting.url },
    })
    view.send({ method: "ui/notifications/host-context-changed", params: { theme: "light" } })
    expect(view.window.document.documentElement.getAttribute("data-theme")).toBe("light")
  })

  test.each([
    [1, 0, "1 question"],
    [2, 0, "2 questions"],
    [0, 1, "1 action needed"],
    [0, 2, "2 actions needed"],
    [1, 1, "1 question, 1 action needed"],
  ])("words %i questions and %i actions", async (questions, actions, words) => {
    const view = await mount({})
    view.show({ ...waiting, questions, actions })
    expect(view.byId("counts").textContent).toBe(words)
  })

  test("a result with nothing to show stays hidden and reports zero height", async () => {
    const view = await mount({ theme: "light" })
    view.show(undefined)
    expect(view.byId("line").hidden).toBe(true)
    const sizes = view.posted.filter((m) => m.method === "ui/notifications/size-changed")
    expect(sizes.at(-1)?.params?.height).toBe(0)
  })

  test.each([{ error: { code: 1 } }, { result: { isError: true } }])(
    "shows the address when the host will not open it: %o",
    async (refusal) => {
      const view = await mount({}, refusal)
      view.show({ kind: "finished", title: "Ship", url: waiting.url })
      expect(view.byId("what").textContent).toBe("Workstream finished")
      expect(view.byId("counts").textContent).toBe("")
      view.byId("open").click()
      await Bun.sleep(1)
      expect(view.byId("open").textContent).toBe(waiting.url)
    },
  )
})
