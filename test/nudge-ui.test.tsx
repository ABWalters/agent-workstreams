import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import type { HomeEntry, NudgeView, Stale } from "@threadwrangler/contract"
import * as core from "@threadwrangler/core"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
let Home: typeof import("../src/ui/Home.tsx").Home
let Page: typeof import("../src/ui/Page.tsx").Page
let render: typeof import("solid-js/web").render
let ui: typeof import("@threadwrangler/core")

beforeAll(async () => {
  dom = installDom("http://hub.test/thread/ws")
  Home = (await import("../src/ui/Home.tsx")).Home
  Page = (await import("../src/ui/Page.tsx")).Page
  render = (await import("solid-js/web")).render
  ui = await import("@threadwrangler/core")
})
afterAll(() => dom.restore())

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  document.body.innerHTML = ""
  location.hash = ""
})

const NOW = Date.now()
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString()
const stale = (min: number): Stale => ({ since: ago(min), minutes: min })
const nudge = (over: Partial<NudgeView> = {}): NudgeView => ({
  id: "n1",
  at: ago(2),
  state: "delivered",
  idleMinutes: 120,
  reason: null,
  retryAt: new Date(NOW + 8 * 60_000).toISOString(),
  ...over,
})

describe("the Nudge button's states", () => {
  test("idle shows how long, and offers the nudge", () => {
    expect(ui.nudgeButton(stale(125), null, NOW)).toMatchObject({
      label: "Idle 2 h · Nudge",
      disabled: false,
    })
  })
  test("a delivered nudge reads Nudged with its time and is disabled until the cooldown ends", () => {
    const state = ui.nudgeButton(stale(125), nudge(), NOW)
    expect(state.label).toMatch(/^Nudged \d/)
    expect(state.disabled).toBe(true)
    const later = ui.nudgeButton(stale(140), nudge(), NOW + 9 * 60_000)
    expect(later).toMatchObject({ disabled: false, label: "Idle 2 h · Nudge" })
  })
  test("a failed nudge says why and can be tried again", () => {
    const none = nudge({ state: "no_listener", retryAt: null })
    expect(ui.nudgeButton(stale(60), none, NOW)).toMatchObject({
      label: "No agent listening · Try again",
      disabled: false,
    })
  })
})

describe("Home's idle line", () => {
  test("a send of 0 items reads as idle, not as a send", () => {
    const line = core.sentLine({ phase: "waiting", items: 0, since: ago(65) }, NOW)
    expect(line).toBe("Idle 1 h")
    expect(core.sentLine({ phase: "waiting", items: 2, since: ago(65) }, NOW)).toBe(
      "Sent 2 items · no reply in 1 h",
    )
  })
})

function entry(over: Partial<HomeEntry> & { state?: "active" | "finished" } = {}): HomeEntry {
  const { state = "active", ...rest } = over
  return {
    thread: {
      id: "ws",
      title: "Home composer",
      state,
      summary: "Building the composer",
      owner: "ses_a",
      createdBy: "ses_a",
      createdAt: ago(300),
      updatedAt: ago(200),
    },
    turn: { turn: "you", since: null },
    needsYou: 1,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: stale(200),
    nudge: null,
    ...rest,
  }
}

const until = async (check: () => boolean) => {
  for (let i = 0; i < 100; i++) {
    if (check()) return
    await new Promise((r) => setTimeout(r, 10))
  }
  throw new Error(`never true: ${document.body.textContent}`)
}

async function home(entries: HomeEntry[], onNudge?: (body: unknown) => Response, tab?: string) {
  const calls: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    calls.push(`${init?.method ?? "GET"} ${path}`)
    if (path === "/api/home")
      return Response.json({ home: entries, away: [], sessions: [], requests: [] })
    if (path === "/api/sessions") return Response.json({ sessions: [], lastUsed: null })
    if (path.endsWith("/nudges") && onNudge) return onNudge(JSON.parse(String(init?.body)))
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const host = document.createElement("div")
  document.body.appendChild(host)
  const dispose = render(() => <Home />, host)
  await until(() => host.textContent?.includes(" with agent.") ?? false)
  await until(() => host.textContent?.includes("Home composer") ?? false)
  return { host, calls, dispose }
}
const nudgeButton = (host: HTMLElement) =>
  host.querySelector<HTMLButtonElement>("button[data-nudge]")

describe("Nudge on Home", () => {
  test("a stale card has the button and a fresh one has none", async () => {
    const a = await home([entry({ stale: null })])
    expect(nudgeButton(a.host)).toBeNull()
    a.dispose()
    document.body.innerHTML = ""
    const c = await home([entry()])
    expect(nudgeButton(c.host)?.textContent).toContain("Nudge")
    c.dispose()
  })

  test("a tap sends one request with an id, then shows Nudged and disables", async () => {
    let body: { id?: string } = {}
    const { host, calls, dispose } = await home([entry()], (b) => {
      body = b as { id?: string }
      return Response.json(
        nudge({
          at: new Date().toISOString(),
          retryAt: new Date(Date.now() + 600_000).toISOString(),
        }),
      )
    })
    nudgeButton(host)?.click()
    await until(() => nudgeButton(host)?.textContent?.startsWith("Nudged") ?? false)
    expect(nudgeButton(host)?.disabled).toBe(true)
    expect(body.id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
    nudgeButton(host)?.click()
    expect(calls.filter((c) => c.startsWith("POST"))).toHaveLength(1)
    dispose()
  })

  test("a refusal is shown and the button stays available", async () => {
    const { host, dispose } = await home([entry()], () =>
      Response.json({ error: "w was nudged" }, { status: 429 }),
    )
    nudgeButton(host)?.click()
    await until(() => host.textContent?.includes("w was nudged") ?? false)
    expect(nudgeButton(host)?.disabled).toBe(false)
    dispose()
  })
})

describe("Nudge on the thread page", () => {
  const view = (state: "active" | "finished", over: Record<string, unknown> = {}) => ({
    thread: {
      id: "ws",
      title: "Home composer",
      state,
      summary: "Building",
      owner: null,
      createdBy: null,
      createdAt: ago(300),
      updatedAt: ago(200),
    },
    blocks: [],
    events: [],
    notes: [],
    archives: [],
    turn: { turn: "agent", since: null },
    undelivered: [],
    changes: { opened: true, entries: [] },
    holder: null,
    sends: [],
    stale: stale(200),
    nudges: [],
    ...over,
  })
  async function page(v: unknown) {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.startsWith("/api/threads/ws")) return Response.json(v)
      if (path === "/api/home")
        return Response.json({ home: [], away: [], sessions: [], requests: [] })
      return new Response("{}", { status: 404 })
    }) as unknown as typeof fetch
    const host = document.createElement("div")
    document.body.appendChild(host)
    const dispose = render(() => <Page id="ws" />, host)
    await until(() => host.textContent?.includes("Home composer") ?? false)
    return { host, dispose }
  }

  test("shows near the status when stale, disabled after a nudge", async () => {
    const { host, dispose } = await page(view("active", { nudges: [nudge()] }))
    await until(() => !!nudgeButton(host))
    expect(nudgeButton(host)?.textContent).toMatch(/^Nudged/)
    expect(nudgeButton(host)?.disabled).toBe(true)
    dispose()
  })

  test("is absent when the agent wrote recently and on a finished page", async () => {
    const fresh = await page(view("active", { stale: null }))
    expect(nudgeButton(fresh.host)).toBeNull()
    fresh.dispose()
    document.body.innerHTML = ""
    const done = await page(view("finished", { stale: null }))
    expect(nudgeButton(done.host)).toBeNull()
    done.dispose()
  })
})

describe("request ids", () => {
  test("a lost answer reuses its id for the same thread only", async () => {
    const { nudge: postNudge } = await import("../src/ui/platform.ts")
    const ids: string[] = []
    const real = globalThis.fetch
    globalThis.fetch = (async (_url: unknown, init?: { body?: string }) => {
      ids.push(JSON.parse(init?.body ?? "{}").id)
      throw new TypeError("offline")
    }) as unknown as typeof fetch
    try {
      await postNudge("one").catch(() => {})
      await postNudge("two").catch(() => {})
      await postNudge("one").catch(() => {})
    } finally {
      globalThis.fetch = real
    }
    expect(ids[0]).toBe(ids[2])
    expect(ids[1]).not.toBe(ids[0])
  })
})
