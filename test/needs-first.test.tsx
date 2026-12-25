import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test"
import type { HomeEntry, HomeResponse } from "@threadwrangler/contract"
import { installDom } from "../testing/dom.ts"

// Home runs in a browser: a happy-dom window stands in for it, and fetch serves the hub's payload.
let dom: ReturnType<typeof installDom>
let Home: typeof import("../src/ui/Home.tsx").Home
let render: typeof import("solid-js/web").render
let dispose: (() => void) | undefined
let container: HTMLElement

beforeAll(async () => {
  dom = installDom()
  Home = (await import("../src/ui/Home.tsx")).Home
  render = (await import("solid-js/web")).render
})

afterAll(() => dom.restore())

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  dispose?.()
  dispose = undefined
  dom.win.history.replaceState(null, "", "/")
  dom.win.localStorage.clear()
  document.body.innerHTML = ""
})

// A Home entry as the hub lists it. `turn` decides whose turn it is; the rest is what Home reads.
function entry(id: string, turn: "you" | "agent", needsYou: number, question: string | null) {
  return {
    thread: {
      id,
      title: `Title ${id}`,
      owner: null,
      state: turn === "you" ? "waiting" : "active",
      summary: "Summary",
      createdAt: "2026-12-21T10:00:00Z",
      updatedAt: "2026-12-21T10:00:00Z",
    },
    turn: { turn, since: turn === "agent" ? "2026-12-21T10:00:00Z" : null },
    needsYou,
    latestNote: null,
    question,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
  } as unknown as HomeEntry
}

function serveHome(home: HomeEntry[]) {
  const payload: HomeResponse = { home, away: [], sessions: [], requests: [] }
  globalThis.fetch = mock(async () => Response.json(payload)) as unknown as typeof fetch
}

function mountHome() {
  container = document.createElement("div")
  document.body.appendChild(container)
  dispose = render(() => <Home />, container)
}

// Waits until the check holds: Home's list loads after the first paint.
async function until(check: () => boolean) {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 0))
  expect(check()).toBe(true)
}

const tabs = () => [...container.querySelectorAll<HTMLElement>('[role="tab"]')]
const selectedTab = () =>
  tabs().find((t) => t.getAttribute("aria-selected") === "true")?.textContent
// The empty state's link to With agent; it appears only once Home's list has loaded.
const withAgentLink = () =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("with the agent"))

describe("Home opens on Needs you", () => {
  test("Needs you is the default tab when nothing needs the user, with a calm empty state", async () => {
    serveHome([entry("a", "agent", 0, null), entry("b", "agent", 0, null)])
    mountHome()
    await until(() => withAgentLink() !== undefined)

    expect(selectedTab()).toContain("You")
    expect(container.querySelector('a[href="/thread/a"]')).toBeNull()
    expect(container.textContent).toContain("Nothing needs you.")
  })

  test("the empty state's link opens With agent, and a fresh load still starts on Needs you", async () => {
    serveHome([entry("a", "agent", 0, null), entry("b", "agent", 0, null)])
    mountHome()
    await until(() => withAgentLink() !== undefined)

    withAgentLink()?.click()
    await until(() => selectedTab()?.includes("Agent") === true)
    expect(container.querySelector('a[href="/thread/a"]')).not.toBeNull()
    expect(dom.win.location.hash).toBe("#moving")
  })

  test("a tab named in the URL hash is kept on load", async () => {
    serveHome([entry("a", "agent", 0, null)])
    dom.win.history.replaceState(null, "", "/#moving")
    mountHome()
    await until(() => tabs().length === 2)
    expect(selectedTab()).toContain("Agent")
  })

  test("finished threads sit under a Finished heading on You, after the calm empty state", async () => {
    const done = entry("done", "agent", 0, null)
    done.thread.state = "finished"
    serveHome([done])
    mountHome()
    await until(() => container.textContent?.includes("Finished") === true)
    expect(selectedTab()).toContain("You")
    expect(container.textContent?.indexOf("Nothing needs you.")).toBeLessThan(
      container.textContent?.indexOf("Finished") ?? -1,
    )
    expect(container.querySelector('a[href="/thread/done"]')).not.toBeNull()
  })

  test("the removed Idle hash opens You", async () => {
    serveHome([entry("a", "agent", 0, null)])
    dom.win.history.replaceState(null, "", "/#idle")
    mountHome()
    await until(() => tabs().length === 2)
    expect(selectedTab()).toContain("You")
  })
})
