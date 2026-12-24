// The side panel (/panel?to=<session>): Home for one session, driven as the user sees it.
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import type { HomeEntry, HomeResponse, KnownSession, RequestView } from "@status-hub/contract"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
let Panel: typeof import("../src/ui/Panel.tsx").Panel
let render: typeof import("solid-js/web").render
let dispose: (() => void) | undefined
let container: HTMLElement

beforeAll(async () => {
  dom = installDom()
  Panel = (await import("../src/ui/Panel.tsx")).Panel
  render = (await import("solid-js/web")).render
})
afterAll(() => dom.restore())

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  dispose?.()
  dispose = undefined
  dom.win.localStorage.clear()
  document.body.innerHTML = ""
})

const entry = (id: string, title: string, owner: string, need = 1) =>
  ({
    workstream: { id, title, state: "active", summary: "", owner, updatedAt: "2026-12-21T09:00Z" },
    turn: { turn: need ? "you" : "agent", since: null },
    needsYou: need,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: null,
    nudge: null,
  }) as unknown as HomeEntry

const HOME = {
  home: [entry("maps", "Offline maps", "ses_a"), entry("menu", "Spring menu", "ses_b")],
  away: [
    {
      ...entry("gps", "Battery drain", "ses_a"),
      workstream: {
        ...entry("gps", "Battery drain", "ses_a").workstream,
        snoozed: { at: "2026-12-21T09:00Z", until: "2027-01-04T09:00:00Z" },
      },
    },
  ],
  sessions: [],
  requests: [{ id: "req_b", to: "ses_b", state: "waiting", text: "Elsewhere" } as RequestView],
} as unknown as HomeResponse

async function open(to: string, status: KnownSession["status"] = "online") {
  const posted: unknown[] = []
  dom.win.history.replaceState(null, "", `/panel?to=${to}`)
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path === "/api/home") return Response.json(HOME)
    const session = { id: "ses_a", title: "Trail app", project: "trail-app", status }
    // ses_sub is a subagent of ses_a: the hub answers with the main chat.
    if (path === "/api/sessions/ses_a" || path === "/api/sessions/ses_sub") {
      return Response.json(session)
    }
    if (path === "/api/sessions") return Response.json({ sessions: [session], lastUsed: "ses_b" })
    if (path === "/api/requests") {
      posted.push(JSON.parse(String(init?.body)))
      return Response.json({ request: "req_new", holdUntil: "" }, { status: 201 })
    }
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(() => <Panel />, container)
  return { posted }
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`never true; page: ${container.textContent}`)
}
const shows = (text: string) => until(() => container.textContent?.includes(text) ?? false)
const button = (label: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(label))

describe("the side panel", () => {
  test("shows only this session's workstreams, and its links stay in the panel", async () => {
    await open("ses_a")
    await shows("Offline maps")
    expect(container.textContent).not.toContain("Spring menu")
    expect(container.textContent).not.toContain("Elsewhere")
    expect(container.textContent).not.toContain("other sessions")
    const card = [...container.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Offline maps"),
    )
    expect(card?.getAttribute("href")).toBe("/panel/w/maps?to=ses_a")
  })

  test("has the You, Agent, Idle and Snoozed pills, scoped to the session", async () => {
    await open("ses_a")
    await shows("Offline maps")
    const tabs = () => [...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent)
    expect(tabs()).toEqual(["You1", "Agent0", "Idle0", "Snoozed1"])
    dom.win.history.replaceState(null, "", "/panel?to=ses_a#snoozed")
    dom.win.dispatchEvent(new dom.win.Event("hashchange"))
    await shows("Battery drain")
    expect(container.textContent).not.toContain("Offline maps")
    button("You")?.click()
    await shows("Offline maps")
  })

  test("the composer sends to the panel's session, with no picker", async () => {
    // Opened with a subagent's id: everything goes to its main chat.
    const { posted } = await open("ses_sub")
    await shows("Offline maps")
    button("Start a workstream")?.click()
    await until(() => !!container.querySelector("textarea"))
    await shows("To Trail app")
    expect(container.querySelector('button[aria-label^="To "]')).toBeNull()
    const field = container.querySelector("textarea") as HTMLTextAreaElement
    field.value = "Add an elevation chart"
    field.dispatchEvent(new dom.win.Event("input", { bubbles: true }) as unknown as Event)
    await until(() => !(button("Start") as HTMLButtonElement).disabled)
    button("Start")?.click()
    await until(() => posted.length === 1)
    expect(posted[0]).toMatchObject({ to: "ses_a", text: "Add an elevation chart" })
    expect(location.search).toBe("?to=ses_a")
  })

  test("an ended session stays readable and takes no new work", async () => {
    await open("ses_a", "gone")
    await shows("This session has ended")
    await shows("Offline maps")
    expect(button("Start a workstream")).toBeUndefined()
  })

  test("an unknown session says so and offers no composer", async () => {
    await open("ses_nope")
    await shows("We can’t find this session")
    expect(button("Start a workstream")).toBeUndefined()
  })
})
