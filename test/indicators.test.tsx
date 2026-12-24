import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test"
import type { AttentionItem } from "@status-hub/core"
import { createSignal } from "solid-js"
import { installDom } from "../testing/dom.ts"

// The Activity dot and card, and the Needs-you sliver, in a happy-dom window with the hub mocked.
let dom: ReturnType<typeof installDom>
let Page: typeof import("../src/ui/Page.tsx").Page
let NeedsYouSliver: typeof import("../src/ui/components/NeedsYouSliver.tsx").NeedsYouSliver
let draftsFor: typeof import("../src/ui/drafts.ts").draftsFor
let forgetDrafts: typeof import("../src/ui/drafts.ts").forgetDrafts
let render: typeof import("solid-js/web").render
let realCustomEvent: typeof CustomEvent

beforeAll(async () => {
  dom = installDom("http://hub.test/w/ws")
  Object.assign(globalThis, {
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  realCustomEvent = globalThis.CustomEvent
  Object.assign(globalThis, { CustomEvent: dom.win.CustomEvent })
  Object.assign(dom.win.HTMLElement.prototype, { scrollIntoView() {} })
  Object.assign(dom.win, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  })
  Page = (await import("../src/ui/Page.tsx")).Page
  NeedsYouSliver = (await import("../src/ui/components/NeedsYouSliver.tsx")).NeedsYouSliver
  ;({ draftsFor, forgetDrafts } = await import("../src/ui/drafts.ts"))
  render = (await import("solid-js/web")).render
})
afterAll(() => {
  Object.assign(globalThis, { CustomEvent: realCustomEvent })
  dom.restore()
})

const realFetch = globalThis.fetch
const NOW = "2026-12-21T10:00:00Z"
const ask = (id: string, question: string) => ({
  id,
  kind: "Ask",
  fingerprint: "v1",
  tree: { type: "root", children: [{ type: "mdxJsxFlowElement", name: "Ask", children: [] }] },
  answered: false,
  chosen: [] as string[],
  changed: null,
  comments: [],
  version: 1,
  createdAt: NOW,
  updatedAt: NOW,
  interactive: {
    type: "ask" as const,
    question,
    multi: false,
    allowText: false,
    options: [{ id: "a", label: "Do A", recommended: false }],
  },
})
const billing = (version: number) => ({
  workstream: {
    id: "billing",
    title: "Billing",
    owner: null,
    state: "active",
    summary: "",
    updatedAt: NOW,
  },
  turn: { turn: "agent", since: null },
  needsYou: 0,
  question: null,
  latestNote: { type: "notification", id: "n1", at: NOW, text: "Invoices reconciled" },
  changes: { opened: true, fresh: 0, updated: version - 1 },
  sent: null,
})

let blocks: unknown[]
let finished: boolean
let reads: string[]
beforeEach(() => {
  blocks = [ask("q1", "Which path?"), ask("q2", "Which name?"), ask("q3", "Which date?")]
  finished = false
  // Billing's one block changed since it was read, until the viewer says it has read it.
  let billingVersion = 2
  reads = []
  globalThis.fetch = mock(async (url: string, init?: RequestInit) => {
    const path = String(url)
    if (path === "/api/home")
      return Response.json({ home: [billing(billingVersion)], sessions: [] })
    if (path.endsWith("/reads")) {
      reads.push(`${path} ${init?.body}`)
      if (path.includes("billing")) billingVersion = 1
      return new Response(null, { status: 204 })
    }
    if (path.startsWith("/api/workstreams/ws"))
      return Response.json({
        workstream: {
          id: "ws",
          title: "Work",
          state: finished ? "finished" : "waiting",
          summary: "",
          owner: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        blocks,
        events: [],
        notes: [],
        archives: [],
        turn: { turn: "you", since: null },
        undelivered: [],
        changes: { opened: true, entries: [] },
        sends: [],
      })
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
  forgetDrafts()
  dom.win.localStorage.clear()
  dom.win.document.body.innerHTML = ""
})

const tick = async () => {
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 5))
}
const doc = () => dom.win.document as unknown as Document
const q = (sel: string) => doc().querySelector<HTMLElement>(sel)
const fire = (el: Element | Document, event: unknown) => el.dispatchEvent(event as Event)
const click = (el: Element | null) =>
  fire(el as Element, new dom.win.MouseEvent("click", { bubbles: true }))
const key = (k: string) =>
  fire(doc(), new dom.win.KeyboardEvent("keydown", { key: k, bubbles: true }))
async function mountPage() {
  const host = doc().createElement("div") as HTMLElement
  doc().body.appendChild(host)
  const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
  await tick()
  return dispose
}

describe("the page's bar", () => {
  test("holds back, status, session and menu; the title stands alone", async () => {
    const dispose = await mountPage()
    const bar = q("header")
    expect(bar?.querySelector('a[href="/"]')?.getAttribute("aria-label")).toBe("All workstreams")
    expect(bar?.textContent).toContain("Waiting on you")
    expect(bar?.querySelector("[data-session]")?.textContent).toBe("No session")
    expect(bar?.querySelector('[aria-label="Snooze or archive"]')).not.toBeNull()
    // Home has only Billing, which does not need you: nowhere to step.
    expect(bar?.querySelectorAll("button[disabled]")).toHaveLength(2)
    expect(q("h1")?.parentElement?.querySelector('a[href="/"]')).toBeNull()
    dispose()
  })
})

describe("the Activity dot", () => {
  test("shows the unread count, lists every workstream, and mark all seen clears it", async () => {
    const dispose = await mountPage()
    const dot = q("[data-activity]")
    expect(dot?.getAttribute("aria-label")).toBe("Activity, 1 unread")
    expect(dot?.textContent).toBe("1")
    click(dot)
    await tick()
    const rows = [...doc().querySelectorAll("[data-activity-card] a")]
    expect(rows).toHaveLength(1)
    expect(rows[0]?.getAttribute("href")).toBe("/w/billing")
    expect(rows[0]?.textContent).toContain("Invoices reconciled")
    expect(rows[0]?.textContent).toContain("1 updated")
    const mark = [...doc().querySelectorAll("[data-activity-card] button")].find((b) =>
      b.textContent?.includes("Mark all seen"),
    )
    click(mark ?? null)
    await tick()
    expect(reads).toContain('/api/workstreams/billing/reads {"action":"all"}')
    dispose()
  })

  test("Escape and an outside tap close the card; the page shows no second status chip", async () => {
    const dispose = await mountPage()
    click(q("[data-activity]"))
    await tick()
    expect(q("[data-activity-card]")).not.toBeNull()
    key("Escape")
    await tick()
    expect(q("[data-activity-card]")).toBeNull()
    click(q("[data-activity]"))
    await tick()
    fire(
      q("[data-activity-scrim]") as Element,
      new dom.win.MouseEvent("pointerdown", { bubbles: true }),
    )
    await tick()
    expect(q("[data-activity-card]")).toBeNull()
    const page = doc().body.textContent ?? ""
    expect(page).not.toContain("Mark all seen")
    expect(page).not.toContain("3 need you")
    expect(q(".edge-tabs")).toBeNull()
    dispose()
  })

  test("with nothing to show, the card says so", async () => {
    globalThis.fetch = mock(async (url: string) =>
      String(url) === "/api/home"
        ? Response.json({ home: [], sessions: [] })
        : Response.json({
            workstream: {
              id: "ws",
              title: "Work",
              state: "waiting",
              summary: "",
              owner: null,
              createdAt: NOW,
              updatedAt: NOW,
            },
            blocks: [],
            events: [],
            notes: [],
            archives: [],
            turn: { turn: "you", since: null },
            undelivered: [],
            changes: { opened: true, entries: [] },
            sends: [],
          }),
    ) as unknown as typeof fetch
    const dispose = await mountPage()
    click(q("[data-activity]"))
    await tick()
    expect(q("[data-activity-card]")?.textContent).toContain("Nothing new")
    dispose()
  })
})

describe("the Needs-you sliver on a page", () => {
  test("one dot per open question; a tap opens the stops and a stop jumps to its block", async () => {
    const dispose = await mountPage()
    expect(doc().querySelectorAll(".sliver-dot")).toHaveLength(3)
    expect(q(".sliver-stops")).toBeNull()
    click(q(".sliver-btn"))
    await tick()
    const stops = [...doc().querySelectorAll(".stop")]
    expect(stops.map((s) => s.textContent)).toEqual([
      expect.stringContaining("Which path?"),
      expect.stringContaining("Which name?"),
      expect.stringContaining("Which date?"),
    ])
    click(stops[1] ?? null)
    await tick()
    expect(q("#block-q2")?.classList.contains("block-glow")).toBe(true)
    expect(q(".sliver-stops")).toBeNull()
    dispose()
  })

  test("it hides while a comment sheet is open and is absent on a finished page", async () => {
    const dispose = await mountPage()
    expect(q("[data-sliver]")?.getAttribute("data-hidden")).toBe("false")
    draftsFor("ws").startCompose("q1")
    await tick()
    expect(q("[data-sliver]")?.getAttribute("data-hidden")).toBe("true")
    dispose()
    doc().body.innerHTML = ""
    forgetDrafts()
    finished = true
    const again = await mountPage()
    expect(q("[data-sliver]")).toBeNull()
    again()
  })

  test("while the Activity card is open the sliver steps aside", async () => {
    const dispose = await mountPage()
    click(q("[data-activity]"))
    await tick()
    expect(q("[data-sliver]")?.getAttribute("data-hidden")).toBe("true")
    dispose()
  })
})

describe("the sliver's stops", () => {
  const item = (block: string, question: string | undefined, label: string): AttentionItem => ({
    key: `${block}/${question ?? ""}`,
    block,
    kind: "question",
    label,
    ...(question ? { question } : {}),
  })

  test("an Asks group's questions are its steps, and the keyboard hides it", async () => {
    const [covered, setCovered] = createSignal(false)
    const selected: unknown[] = []
    doc().addEventListener("status-hub:ask-select", (e) => selected.push((e as CustomEvent).detail))
    const host = doc().createElement("div") as HTMLElement
    doc().body.appendChild(host)
    const items = [item("g", "a", "First?"), item("g", "b", "Second?")]
    const dispose = render(
      () => <NeedsYouSliver items={items} covered={covered()} finished={false} />,
      host as unknown as HTMLElement,
    )
    expect(doc().querySelectorAll(".sliver-dot")).toHaveLength(2)
    click(q(".sliver-btn"))
    await tick()
    click(doc().querySelectorAll(".stop")[1] ?? null)
    await tick()
    expect(JSON.stringify(selected)).toContain('"question":"b"')
    setCovered(true)
    await tick()
    expect(q("[data-sliver]")?.hasAttribute("inert")).toBe(true)
    dispose()
  })

  test("the last answer leaves no pill; a polite line says All clear for a screen reader", async () => {
    const [items, setItems] = createSignal([item("a", undefined, "Which?")])
    const host = doc().createElement("div") as HTMLElement
    doc().body.appendChild(host)
    const dispose = render(
      () => <NeedsYouSliver items={items()} covered={false} finished={false} />,
      host as unknown as HTMLElement,
    )
    setItems([])
    await tick()
    expect(q("[data-sliver]")).toBeNull()
    expect(q("[role=status]")?.textContent).toBe("All clear")
    dispose()
  })
})

describe("nudges in the Activity card", () => {
  const nudgeOf = (state: string, at: string) => ({ id: "n1", at, state, idleMinutes: 90 })
  async function openCard(nudge: unknown) {
    const real = globalThis.fetch
    globalThis.fetch = mock(async (url: string, init?: RequestInit) =>
      String(url) === "/api/home"
        ? Response.json({ home: [{ ...billing(2), nudge }], sessions: [] })
        : real(url, init),
    ) as unknown as typeof fetch
    const dispose = await mountPage()
    click(q("[data-activity]"))
    await tick()
    return dispose
  }

  test("a recent nudge is a calm row with its time and result, and is not unread", async () => {
    const now = new Date().toISOString()
    const dispose = await openCard(nudgeOf("no_listener", now))
    const row = q('[data-activity-card] [data-kind="nudge"]')
    expect(row?.textContent).toContain("Billing")
    expect(row?.textContent).toContain("You nudged · no agent listening")
    expect(row?.getAttribute("data-unread")).toBe("false")
    expect(row?.querySelector("time")?.textContent).toMatch(/\d\d:\d\d/)
    // Only the changed workstream counts as unread.
    expect(q("[data-activity]")?.getAttribute("aria-label")).toBe("Activity, 1 unread")
    dispose()
  })

  test("delivered and failed read plainly; an old nudge is gone", async () => {
    const { activityRows, NUDGE_WINDOW_MS } = await import("@status-hub/core")
    const entry = (state: string, at: string) =>
      ({
        ...billing(1),
        latestNote: null,
        workstream: { ...billing(1).workstream, summary: "" },
        nudge: nudgeOf(state, at),
      }) as never
    const at = "2026-12-22T09:00:00Z"
    const now = Date.parse(at) + 60_000
    const text = (state: string) => activityRows([entry(state, at)], now).map((r) => r.text)
    expect(text("delivered")).toEqual(["You nudged · delivered"])
    expect(text("failed")).toEqual(["You nudged · failed"])
    expect(activityRows([entry("delivered", at)], Date.parse(at) + NUDGE_WINDOW_MS + 1)).toEqual([])
  })
})

describe("activity rows", () => {
  test("every unread workstream counts, though the card lists only the newest eight", async () => {
    const { activityRows, ACTIVITY_LIMIT } = await import("@status-hub/core")
    const entries = Array.from({ length: 10 }, (_, i) => ({
      workstream: {
        id: `w${i}`,
        title: `W${i}`,
        state: "waiting",
        summary: "s",
        updatedAt: `2026-12-22T09:${String(i).padStart(2, "0")}:00Z`,
      },
      changes: { opened: true, fresh: 1, updated: 0 },
      turn: { turn: "you", since: null },
      latestNote: null,
    }))
    const rows = activityRows(entries as never)
    expect(rows).toHaveLength(10)
    expect(rows.filter((r) => r.unread)).toHaveLength(10)
    expect(rows.slice(0, ACTIVITY_LIMIT)).toHaveLength(8)
  })
})
