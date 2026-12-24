import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import type {
  HomeEntry,
  HomeResponse,
  KnownSession,
  RequestView,
  SessionsResponse,
} from "@status-hub/contract"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
let Home: typeof import("../src/ui/Home.tsx").Home
let render: typeof import("solid-js/web").render
let forgetSends: typeof import("../src/ui/sends.ts").forgetSends
let setDraft: typeof import("../src/ui/startDraft.ts").setDraft
let dispose: (() => void) | undefined
let container: HTMLElement

beforeAll(async () => {
  dom = installDom()
  Home = (await import("../src/ui/Home.tsx")).Home
  forgetSends = (await import("../src/ui/sends.ts")).forgetSends
  render = (await import("solid-js/web")).render
  setDraft = (await import("../src/ui/startDraft.ts")).setDraft
})
afterAll(() => dom.restore())

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  dispose?.()
  dispose = undefined
  setDraft({ text: "", to: null })
  forgetSends()
  dom.win.localStorage.clear()
  document.body.innerHTML = ""
})

const session = (id: string, title: string, project: string, status: KnownSession["status"]) =>
  ({
    id,
    title,
    project,
    directory: `/work/${project}`,
    lastSeen: "2026-12-21T09:00:00Z",
    status,
    workstreams: 1,
  }) satisfies KnownSession

const SESSIONS: SessionsResponse = {
  sessions: [
    session("ses_a", "Offline map tiles", "trail-notes", "online"),
    session("ses_b", "Pricing research", "notes-site", "online"),
    session("ses_old", "Old icon cleanup", "sandbox", "gone"),
  ],
  lastUsed: "ses_a",
}

function request(over: Partial<RequestView> = {}): RequestView {
  return {
    id: "req_1",
    at: new Date().toISOString(),
    state: "waiting",
    holdUntil: new Date().toISOString(),
    to: "ses_a",
    toTitle: "Offline map tiles",
    toStatus: "online",
    subject: "",
    text: "Add an elevation chart",
    images: [],
    sentAt: new Date().toISOString(),
    reason: null,
    ...over,
  }
}

// A hub in a closure: Home's payload, the sessions, and a log of the calls the viewer makes.
function hub(initial: Partial<HomeResponse> = {}, sessions: SessionsResponse = SESSIONS) {
  const state: HomeResponse = { home: [], away: [], sessions: [], requests: [], ...initial }
  const calls: { method: string; path: string; body: unknown }[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    const method = init?.method ?? "GET"
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (path === "/api/home") return Response.json(state)
    if (path === "/api/sessions") return Response.json(sessions)
    if (path === "/api/requests" && method === "POST") {
      return Response.json({ request: "req_new", holdUntil: "", holdMs: 1 }, { status: 201 })
    }
    if (method === "DELETE") return new Response(null, { status: 204 })
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  return { state, calls }
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`never true; page: ${container.textContent}`)
}
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(label))
const type = (el: HTMLTextAreaElement, text: string) => {
  el.value = text
  el.dispatchEvent(new dom.win.Event("input", { bubbles: true }) as unknown as Event)
}

async function mount() {
  const { Home: H } = { Home }
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(() => <H />, container)
  await until(() => container.textContent?.includes("Start a workstream") ?? false)
}
async function open() {
  button("Start a workstream")?.click()
  await until(() => !!container.querySelector("textarea"))
  await until(() => container.textContent?.includes("Offline map tiles") ?? false)
}
const startButton = () => button("Start") as HTMLButtonElement
const compose = () => container.querySelector("textarea") as HTMLTextAreaElement

describe("the Home pill", () => {
  test("stays closed until it is tapped, also once the sessions are read", async () => {
    const { calls } = hub()
    await mount()
    await until(() => calls.some((c) => c.path === "/api/sessions"))
    await new Promise((r) => setTimeout(r, 20))
    expect(container.querySelector("textarea")).toBeNull()
  })

  test("opens with the last session used, named in words, and Start needs a message", async () => {
    hub()
    await mount()
    await open()
    const to = container.querySelector<HTMLButtonElement>('button[aria-label^="To "]')
    expect(to?.textContent).toContain("Offline map tiles")
    expect(to?.textContent).toContain("last used")
    expect(startButton().disabled).toBe(true)
    type(compose(), "Add an elevation chart")
    await until(() => !startButton().disabled)
  })

  test("the pill's composer has a mic and image input, and a picture goes out with the message", async () => {
    const { calls } = hub()
    await mount()
    await open()
    const composer = container.querySelector("[data-composer]")
    expect(composer?.querySelector('button[aria-label="Dictate"]')).not.toBeNull()
    expect(composer?.querySelector('button[aria-label^="Attach an image"]')).not.toBeNull()
    const { setDraft: put } = await import("../src/ui/startDraft.ts")
    put({ text: "", to: "ses_a", images: ["0123456789ab.jpg"] })
    await until(() => !startButton().disabled)
    startButton().click()
    await until(() => calls.some((c) => c.path === "/api/requests"))
    expect(calls.find((c) => c.path === "/api/requests")?.body).toMatchObject({
      to: "ses_a",
      text: "",
      images: ["0123456789ab.jpg"],
    })
  })

  test("with no last session, Start stays off until one is chosen", async () => {
    hub({}, { ...SESSIONS, lastUsed: null })
    await mount()
    button("Start a workstream")?.click()
    await until(() => !!container.querySelector("textarea"))
    type(compose(), "Hello")
    await until(() => container.textContent?.includes("Choose a session") ?? false)
    expect(startButton().disabled).toBe(true)
  })

  test("the picker groups by project; a session that has ended is greyed and cannot be picked", async () => {
    hub()
    await mount()
    await open()
    container.querySelector<HTMLButtonElement>('button[aria-label^="To "]')?.click()
    await until(() => container.textContent?.includes("Old icon cleanup") ?? false)
    const rows = [...container.querySelectorAll<HTMLButtonElement>('[role="option"]')]
    const gone = rows.find((r) => r.textContent?.includes("Old icon cleanup"))
    expect(gone?.disabled).toBe(true)
    expect(gone?.textContent).toContain("ended")
    expect(container.textContent).toContain("sandbox")
    expect(container.textContent).toContain("Recent")
    rows.find((r) => r.textContent?.includes("Pricing research"))?.click()
    await until(() =>
      (container.querySelector('button[aria-label^="To "]')?.textContent ?? "").includes(
        "Pricing research",
      ),
    )
  })

  test("Start sends the message to the visible session and clears the pill", async () => {
    const { calls } = hub()
    await mount()
    await open()
    type(compose(), "Add an elevation chart")
    await until(() => !startButton().disabled)
    startButton().click()
    await until(() => calls.some((c) => c.method === "POST" && c.path === "/api/requests"))
    expect(calls.find((c) => c.path === "/api/requests")?.body).toMatchObject({
      to: "ses_a",
      text: "Add an elevation chart",
    })
    await until(() => !container.querySelector("textarea"))
    expect(container.textContent).toContain("Start a workstream")
  })

  test("Undo on the snackbar withdraws the message and puts it back in the pill", async () => {
    const { calls } = hub()
    await mount()
    await open()
    type(compose(), "Add an elevation chart")
    await until(() => !startButton().disabled)
    startButton().click()
    const undo = () => document.body.querySelector<HTMLButtonElement>("[data-send] button")
    await until(() => !!undo())
    expect(document.body.textContent).toContain("Sent to Offline map tiles")
    undo()?.click()
    await until(() => calls.some((c) => c.method === "DELETE"))
    await until(() => compose()?.value === "Add an elevation chart")
    expect(container.querySelector('button[aria-label^="To Offline map tiles"]')).not.toBeNull()
  })
})

describe("the request card", () => {
  test("a message that went through has no card; the new workstream takes its place, marked New", async () => {
    const { state } = hub({ requests: [request()] })
    await mount()
    // Sent and within the wait: the snackbar confirms it, Home draws nothing for it.
    await until(() => container.textContent?.includes("No workstreams yet.") ?? false)
    expect(container.textContent).not.toContain("Sent.")
    expect(container.textContent).not.toContain("Waiting for")
    expect(container.textContent).not.toContain("Add an elevation chart")
    // The session creates the workstream with the request id: the hub drops the request.
    state.requests = []
    state.home = [
      {
        workstream: {
          id: "elevation-chart",
          title: "Elevation chart",
          owner: "ses_a",
          state: "active",
          summary: "",
          createdAt: "2026-12-21T10:00:00Z",
          updatedAt: "2026-12-21T10:00:00Z",
          request: "req_1",
        },
        turn: { turn: "agent", since: "2026-12-21T10:00:00Z" },
        needsYou: 0,
        latestNote: null,
        question: null,
        changes: { opened: false, fresh: 0, updated: 0 },
        sent: null,
      } as unknown as HomeEntry,
    ]
    // A change event makes Home read the hub again; a fresh mount stands in for it.
    dispose?.()
    document.body.innerHTML = ""
    await mount()
    await until(() => container.textContent?.includes("Elevation chart") ?? false)
    expect(container.textContent).not.toContain("Waiting for")
    expect(container.textContent).toContain("New")

    // Once the user has opened it, it is a plain card in its tab: not at the top, no New.
    ;(state.home[0] as HomeEntry).changes = { opened: true, fresh: 0, updated: 0 }
    dispose?.()
    document.body.innerHTML = ""
    await mount()
    await until(() => container.textContent?.includes("Nothing needs you") ?? false)
    expect(container.textContent).not.toContain("Elevation chart")
    dom.win.location.hash = "#moving"
    await until(() => container.textContent?.includes("Elevation chart") ?? false)
    expect(container.textContent).not.toContain("New")
    dom.win.location.hash = ""
  })

  test("a wait that has run long shows the card again, with Send again", async () => {
    const old = new Date(Date.now() - 20 * 60 * 1000).toISOString()
    hub({ requests: [request({ sentAt: old, at: old })] })
    await mount()
    await until(() => container.textContent?.includes("Still waiting") ?? false)
    expect(container.textContent).toContain("Add an elevation chart")
    expect(button("Send again")).toBeDefined()
  })

  test("not delivered offers Try again and another session; an ended session offers only the second", async () => {
    hub({ requests: [request({ state: "undelivered", reason: "offline" })] })
    await mount()
    await until(() => container.textContent?.includes("Not delivered") ?? false)
    expect(button("Try again")).toBeDefined()
    expect(button("Send to another session")).toBeDefined()
    dispose?.()
    document.body.innerHTML = ""
    hub({ requests: [request({ state: "undelivered", toStatus: "gone" })] })
    await mount()
    await until(() => container.textContent?.includes("has ended") ?? false)
    expect(button("Try again")).toBeUndefined()
    expect(button("Send to another session")).toBeDefined()
  })
})
