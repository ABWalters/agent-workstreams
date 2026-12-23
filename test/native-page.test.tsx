import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import {
  COMMAND_EVENT,
  type HomeEntry,
  type PageCommand,
  parseCommand,
  parseRequest,
} from "@status-hub/contract"
import { createReply, type Reply, type StoragePort, type TransportPort } from "@status-hub/core"
import { installDom } from "../testing/dom.ts"

// The page and the app's reply controller, joined as the bridge joins them.

let dom: ReturnType<typeof installDom>
let Page: typeof import("../src/ui/Page.tsx").Page
let render: typeof import("solid-js/web").render
let dispose: (() => void) | undefined
const realFetch = globalThis.fetch

beforeAll(async () => {
  dom = installDom("http://hub.test/w/ws")
  Page = (await import("../src/ui/Page.tsx")).Page
  render = (await import("solid-js/web")).render
})
afterAll(() => dom.restore())
afterEach(() => {
  dispose?.()
  globalThis.fetch = realFetch
  window.workstreamsNative = undefined
  document.body.innerHTML = ""
  localStorage.clear()
})

const at = new Date().toISOString()
const view = {
  workstream: {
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
  workstream: { id: "kite", title: "Kite", state: "waiting", owner: null },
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
  const app: Reply = createReply({ workstream: "ws", storage: memory(), transport })
  window.workstreamsNative = {
    capabilities,
    send: (message) => {
      const parsed = parseRequest(JSON.parse(JSON.stringify(message)))
      if (parsed.ok) queueMicrotask(() => app.receive(parsed.request))
    },
  }
  const command = (detail: PageCommand) =>
    window.dispatchEvent(new window.CustomEvent(COMMAND_EVENT, { detail }))
  app.attachPage(command, () => {})
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const path = String(input)
    if (path.startsWith("/api/workstreams/ws")) return Response.json(view)
    if (path === "/api/home") return Response.json({ home: [other], sessions: [], requests: [] })
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const host = document.createElement("div")
  document.body.append(host)
  dispose = render(() => <Page id="ws" />, host)
  const drafts = () => JSON.parse(localStorage.getItem("status-hub:drafts:ws") ?? "{}")
  return { host, app, posted, drafts, command }
}

describe("a shell that owns the composer", () => {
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

test("a reply leads on to the next workstream until it is undone or the agent writes", async () => {
  const ask = {
    id: "ask",
    kind: "ask",
    tree: { type: "root", children: [] },
    interactive: { type: "ask", question: "Which bed?", options: [{ id: "a", label: "North" }] },
    answered: false,
    chosen: [],
    threads: [],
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
    await until(() => action("go")?.getAttribute("href") === "/w/kite")
    expect(action("second")?.textContent).toBe("Answer1")
    // Undo: the hub forgets the send and the page reads itself again.
    const fetched = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== "DELETE") return fetched(input)
      Object.assign(view, { sends: [] })
      return new Response(null, { status: 204 })
    }) as typeof fetch
    const buttons = [...page.host.querySelectorAll("button")]
    buttons.find((b) => b.textContent?.trim() === "Undo")?.click()
    await until(() => action("go")?.textContent === "Answer1")
    expect(action("second")).toBeNull()
  } finally {
    Object.assign(view, { blocks: [], sends: [] })
  }
})

test("a command the contract does not know, or with a wrong shape, is dropped", () => {
  const bad = [null, { type: "open" }, { type: "toString" }, { type: "clear", seq: 1 }]
  for (const command of bad) expect(parseCommand(command)).toBeNull()
})
