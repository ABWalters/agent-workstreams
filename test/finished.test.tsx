import { afterEach, beforeAll, describe, expect, mock, test } from "bun:test"
import { Window } from "happy-dom"

// A finished page: the Finished card is the one status, the page is folded away, and nothing on it
// can be replied to or commented on.
const win = new Window({ url: "http://hub.test/thread/ws" })
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Node: win.Node,
  localStorage: win.localStorage,
  sessionStorage: win.sessionStorage,
  HTMLHeadElement: win.HTMLHeadElement,
  location: win.location,
  EventSource: undefined,
  IntersectionObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

let Page: typeof import("../src/ui/Page.tsx").Page
let render: typeof import("solid-js/web").render
let finishedLine: typeof import("@threadwrangler/core").finishedLine
let duration: typeof import("@threadwrangler/core").duration

beforeAll(async () => {
  Page = (await import("../src/ui/Page.tsx")).Page
  render = (await import("solid-js/web")).render
  ;({ finishedLine, duration } = await import("@threadwrangler/core"))
})

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  win.localStorage.clear()
  win.sessionStorage.clear()
  win.document.body.innerHTML = ""
})

const tick = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0))
}

const para = (text: string) => ({
  type: "root",
  children: [{ type: "paragraph", children: [{ type: "text", value: text }] }],
})
const block = (id: string, text: string) => ({
  id,
  kind: "markdown",
  tree: para(text),
  answered: false,
  chosen: [],
  changed: null,
  comments: [],
  version: 1,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  interactive: null,
})

function view(state: string) {
  return {
    thread: {
      id: "ws",
      title: "Pricing page",
      state,
      summary: "Plan table rebuilt",
      owner: null,
      createdAt: "2026-12-21T10:00:00Z",
      updatedAt: "2026-12-21T12:14:00Z",
    },
    blocks: [block("intro", "Old intro words"), block("notes", "Old notes words")],
    events: [],
    notes: [],
    archives: [{ id: "a1", at: "2026-12-21T11:00:00Z", reason: "rewrite", blocks: 3 }],
    turn: { turn: state === "finished" ? "none" : "agent", since: null },
    undelivered: [],
    changes: { opened: true, entries: [] },
    holder: null,
    sends: [
      {
        id: "b1",
        at: "2026-12-21T11:00:00Z",
        state: "sent",
        holdUntil: null,
        sentAt: "2026-12-21T11:00:05Z",
        ackedAt: "2026-12-21T11:01:00Z",
        noListener: false,
        items: [
          {
            type: "response",
            id: "r1",
            at: "2026-12-21T11:00:00Z",
            thread: "ws",
            batch: "b1",
            block: "intro",
            kind: "comment",
            text: "A comment",
          },
        ],
      },
    ],
  }
}

async function open(state: string) {
  globalThis.fetch = mock(async (url: string) => {
    if (String(url) === "/api/home") return Response.json({ home: [], sessions: [] })
    if (String(url).startsWith("/api/threads/ws")) return Response.json(view(state))
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
  const host = win.document.createElement("div")
  win.document.body.appendChild(host)
  const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
  await tick()
  return { host, dispose }
}

describe("a finished page", () => {
  test("the Finished card is the only status, and a reply field reopens the thread", async () => {
    const { host, dispose } = await open("finished")
    const text = host.textContent ?? ""
    expect(host.querySelectorAll("[data-finished-card]").length).toBe(1)
    // The bar says it too; on the page itself only the card does.
    expect(text.match(/Finished/g)?.length).toBe(2)
    expect(host.querySelector(".page-column")?.textContent?.match(/Finished/g)?.length).toBe(1)
    expect(text).toContain("Plan table rebuilt")
    expect(text).toContain("took 2 h 14 min")
    for (const gone of ["updated", "Mark all seen", "You sent", "the agent replied", "Waiting"]) {
      expect(text).not.toContain(gone)
    }
    expect(host.querySelector('textarea[aria-label="Reply to the agent"]')).not.toBeNull()
    expect(host.querySelector('[aria-label="Comment on this block"]')).toBeNull()
    dispose()
  })

  test("the page is folded and hidden until Show the page is pressed", async () => {
    const { host, dispose } = await open("finished")
    const fold = host.querySelector(".fold-body") as unknown as HTMLElement
    expect(fold.classList.contains("open")).toBe(false)
    expect(fold.hasAttribute("inert")).toBe(true)
    const show = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.startsWith("Show the page · 2 blocks"),
    ) as unknown as HTMLButtonElement
    expect(show).toBeDefined()
    // The earlier version is in the ⋯ menu, not on the page.
    expect(host.textContent).not.toContain("Earlier version")
    ;(host.querySelector('[aria-label="More"]') as unknown as HTMLButtonElement).click()
    await tick()
    const earlier = host.ownerDocument.querySelector('[data-fact="earlier"]')
    expect(earlier?.textContent).toContain("3 blocks")
    show.click()
    await tick()
    expect(fold.classList.contains("open")).toBe(true)
    dispose()
  })

  test("a page that is not finished keeps its status and composer", async () => {
    const { host, dispose } = await open("active")
    expect(host.querySelector("[data-finished-card]")).toBeNull()
    expect(host.querySelector('textarea[aria-label="Reply to the agent"]')).not.toBeNull()
    dispose()
  })
})

describe("the Finished card's words", () => {
  test("durations use the longest two units", () => {
    expect(duration(20_000)).toBe("under a minute")
    expect(duration(12 * 60_000)).toBe("12 min")
    expect(duration(134 * 60_000)).toBe("2 h 14 min")
    expect(duration(3 * 3_600_000)).toBe("3 h")
    expect(duration(30 * 3_600_000)).toBe("1 d 6 h")
  })

  test("the line gives the time and the duration, and no duration for a bad clock", () => {
    const now = new Date("2026-12-21T23:00:00")
    expect(finishedLine("2026-12-21T20:46:00", "2026-12-21T23:00:00", now)).toContain(
      "took 2 h 14 min",
    )
    expect(finishedLine("2026-12-21T23:00:00", "2026-12-21T22:00:00", now)).not.toContain("took")
  })
})
