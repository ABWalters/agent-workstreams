import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import {
  COMMAND_EVENT,
  type HomeEntry,
  type PageCommand,
  parseCommand,
  parseRequest,
  REPLY_EVENT,
  reply,
} from "@threadwrangler/contract"
import { createReply, type Reply, type StoragePort, type TransportPort } from "@threadwrangler/core"
import { installDom } from "../testing/dom.ts"

// The page and the app's reply controller, joined as the bridge joins them.

let dom: ReturnType<typeof installDom>
let Page: typeof import("../src/ui/Page.tsx").Page
let render: typeof import("solid-js/web").render
let forgetDrafts: typeof import("../src/ui/drafts.ts").forgetDrafts
let forgetSends: typeof import("../src/ui/sends.ts").forgetSends
let dispose: (() => void) | undefined
const realFetch = globalThis.fetch

beforeAll(async () => {
  dom = installDom("http://hub.test/thread/ws")
  Page = (await import("../src/ui/Page.tsx")).Page
  forgetDrafts = (await import("../src/ui/drafts.ts")).forgetDrafts
  // Other test files share the registry and may hold a store for the same thread.
  forgetDrafts()
  forgetSends = (await import("../src/ui/sends.ts")).forgetSends
  render = (await import("solid-js/web")).render
})
afterAll(() => dom.restore())
afterEach(() => {
  dispose?.()
  globalThis.fetch = realFetch
  window.threadwranglerNative = undefined
  document.body.innerHTML = ""
  forgetSends()
  forgetDrafts()
  localStorage.clear()
})

const at = new Date().toISOString()
const view = {
  thread: {
    id: "ws",
    title: "Garden",
    state: "waiting",
    summary: "",
    createdAt: at,
    updatedAt: at,
  },
  blocks: [],
  events: [],
  notes: [],
  archives: [],
  turn: { turn: "you", since: null },
  undelivered: [],
  changes: { opened: true, entries: [] },
  holder: null,
  sends: [],
  stale: null,
  nudges: [],
}
const other = {
  thread: { id: "kite", title: "Kite", state: "waiting", owner: null },
  turn: { turn: "you", since: null },
  needsYou: 1,
  question: "Which tail?",
  changes: { opened: true, fresh: 0, updated: 0 },
  latestNote: null,
  nudge: null,
} as unknown as HomeEntry

async function until(check: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`never true: ${document.body.textContent}`)
}

function memory(): StoragePort {
  const map = new Map<string, string>()
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) }
}

function open(capabilities: string[]) {
  const posted: unknown[] = []
  const transport = {
    async postBatch(_ws: string, items: unknown, id: string) {
      posted.push(items)
      return { batch: id, holdUntil: at }
    },
  } as unknown as TransportPort
  const app: Reply = createReply({ thread: "ws", storage: memory(), transport })
  window.threadwranglerNative = {
    capabilities,
    send: (message) => {
      const parsed = parseRequest(JSON.parse(JSON.stringify(message)))
      if (!parsed.ok) return
      queueMicrotask(() => {
        app.receive(parsed.request)
        // Unanswered, a request times out after this file's window is gone and fails another test.
        const detail = reply(parsed.request.id, "ok")
        window.dispatchEvent(new window.CustomEvent(REPLY_EVENT, { detail }))
      })
    },
  }
  const command = (detail: PageCommand) =>
    window.dispatchEvent(new window.CustomEvent(COMMAND_EVENT, { detail }))
  app.attachPage(command, () => {})
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = String(input)
    if (path.startsWith("/api/threads/ws")) return Response.json(view)
    if (path === "/api/home") return Response.json({ home: [other], sessions: [], requests: [] })
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const host = document.createElement("div")
  document.body.append(host)
  dispose = render(() => <Page id="ws" />, host)
  const drafts = () => JSON.parse(localStorage.getItem("threadwrangler:drafts:ws") ?? "{}")
  return { host, app, posted, drafts, command }
}

describe("a shell that owns the composer", () => {
  test("draws the comment box: the page asks, and takes the words back as a pending comment", async () => {
    const { draftsFor } = await import("../src/ui/drafts.ts")
    const page = open(["drafts", "comments"])
    await until(() => page.app.getSnapshot().page !== null)
    draftsFor("ws").startCompose("ask", "the gate")
    await until(() => page.app.card.getSnapshot().box !== null)
    expect(page.app.card.getSnapshot().box?.quote).toBe("the gate")
    expect(page.host.querySelector("textarea")).toBeNull()
    page.app.card.type("Which one?")
    page.app.card.add()
    await until(() => (page.drafts().comments ?? []).length === 1)
    expect(page.drafts().comments[0]).toMatchObject({ quote: "the gate", text: "Which one?" })
    expect(page.app.card.getSnapshot().box).toBeNull()
  })

  test("the app's Comment on selected words does nothing on a finished page", async () => {
    const { draftsFor } = await import("../src/ui/drafts.ts")
    const words = { type: "paragraph", children: [{ type: "text", value: "Water the beds." }] }
    const block = { id: "plan", kind: "Text", tree: { type: "root", children: [words] } }
    const rest = { interactive: null, answered: false, chosen: [], changed: null, comments: [] }
    const was = { blocks: view.blocks, state: view.thread.state }
    view.blocks = [{ ...block, ...rest, version: 1, createdAt: at, updatedAt: at }] as never[]
    view.thread.state = "finished"
    const page = open(["drafts", "comments"])
    await until(() => !!page.host.querySelector("#block-plan p"))
    const range = document.createRange()
    range.selectNodeContents(page.host.querySelector("#block-plan p") as Node)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    page.command({ type: "selection", action: "comment" })
    expect(draftsFor("ws").state().compose).toBeNull()
    view.blocks = was.blocks
    view.thread.state = was.state
  })

  test("replaces the page's bar and sends its reply with the page's drafts", async () => {
    const { draftsFor } = await import("../src/ui/drafts.ts")
    const page = open(["drafts"])
    await until(() => page.app.getSnapshot().page?.next?.id === "kite")
    expect(page.host.querySelector("[data-bar]")).toBeNull()

    page.app.type("Looks good")
    draftsFor("ws").pick("ask", "a", false)
    await page.app.send()
    expect(page.posted).toEqual([
      [
        { kind: "answer", block: "ask", choice: ["a"] },
        { kind: "reply", text: "Looks good" },
      ],
    ])
    await until(() => Object.keys(page.drafts().answers ?? {}).length === 0)
    expect(page.app.drafts.getSnapshot().reply).toBe("")
  })

  // The hub is updated before the apps on people's phones are.
  test("an app from before #31 still reads the page's state, so it keeps its composer", async () => {
    const page = open(["drafts"])
    await until(() => page.app.getSnapshot().page !== null)
    // Its parser takes a string or null here, and nothing else.
    expect(page.app.getSnapshot().page?.held).toBeNull()
  })

  test("a field of the page takes the screen", async () => {
    const page = open(["drafts"])
    await until(() => page.app.getSnapshot().page !== null)
    const field = document.createElement("textarea")
    page.host.append(field)
    field.focus()
    field.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }))
    await until(() => page.app.getSnapshot().page?.hidden === true)
  })

  test("an app without the new name, or an older one, leaves the page's bar", async () => {
    const page = open(["haptics", "composer"])
    await until(() => page.host.querySelector("[data-bar]") !== null)
    expect(page.app.getSnapshot().page).toBeNull()
  })
})

test("a reply leads on to the next thread while it is held", async () => {
  const ask = {
    id: "ask",
    kind: "ask",
    tree: { type: "root", children: [] },
    interactive: { type: "ask", question: "Which bed?", options: [{ id: "a", label: "North" }] },
    answered: false,
    chosen: [],
    comments: [],
    changed: null,
    version: 1,
    createdAt: at,
    updatedAt: at,
  }
  const held = {
    id: "s1",
    at,
    state: "held",
    holdUntil: new Date(Date.now() + 60_000).toISOString(),
    sentAt: null,
    ackedAt: null,
    noListener: false,
    items: [{ kind: "reply", text: "Looks good" }],
  }
  Object.assign(view, { blocks: [ask], sends: [held] })
  try {
    const page = open([])
    const action = (slot: string) => page.host.querySelector(`[data-slot=${slot}]`)
    await until(() => action("go")?.getAttribute("href") === "/thread/kite")
    expect(action("second")?.getAttribute("aria-label")).toBe("Answer 1")
  } finally {
    Object.assign(view, { blocks: [], sends: [] })
  }
})

test("a command the contract does not know, or with a wrong shape, is dropped", () => {
  const bad = [null, { type: "open" }, { type: "toString" }, { type: "clear", seq: 1 }]
  for (const command of bad) expect(parseCommand(command)).toBeNull()
})
