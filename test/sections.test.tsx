import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

const { win, restore } = installDom("http://hub.test/thread/ws")
const realCustomEvent = globalThis.CustomEvent
Object.assign(globalThis, {
  IntersectionObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

let Page: typeof import("../src/ui/Page.tsx").Page
let forgetFolds: typeof import("../src/ui/folds.ts").forgetFolds
let render: typeof import("solid-js/web").render
let jumpToBlock: typeof import("../src/ui/components/jump.ts").jumpToBlock
let dispose = () => {}
const realFetch = globalThis.fetch

beforeAll(async () => {
  globalThis.CustomEvent = win.CustomEvent as unknown as typeof CustomEvent
  Page = (await import("../src/ui/Page.tsx")).Page
  ;({ forgetFolds } = await import("../src/ui/folds.ts"))
  ;({ jumpToBlock } = await import("../src/ui/components/jump.ts"))
  render = (await import("solid-js/web")).render
})
afterEach(() => {
  dispose()
  forgetFolds()
  globalThis.fetch = realFetch
  win.localStorage.clear()
  win.document.body.innerHTML = ""
})

const text = (value: string) => ({ type: "text", value })
const h = (depth: number, title: string) => ({
  type: "heading",
  depth,
  id: title.toLowerCase().replaceAll(" ", "-"),
  children: [text(title)],
})
const p = (value: string) => ({ type: "paragraph", children: [text(value)] })
const ask = { type: "mdxJsxFlowElement", name: "Ask", children: [] }

const block = (children: unknown[], extra: object = {}) => ({
  id: "b",
  kind: "Markdown",
  tree: { type: "root", children },
  interactive: null,
  answered: false,
  chosen: [],
  changed: null,
  comments: [] as object[],
  version: 1,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  ...extra,
})

const tick = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0))
}

async function show(shown: ReturnType<typeof block>) {
  dispose()
  forgetFolds()
  win.document.body.innerHTML = ""
  globalThis.fetch = mock(async (url: string) =>
    String(url) === "/api/home"
      ? Response.json({ home: [], sessions: [] })
      : Response.json({
          thread: {
            id: "ws",
            title: "Work",
            state: "active",
            summary: "",
            owner: null,
            createdAt: shown.createdAt,
            updatedAt: shown.updatedAt,
          },
          blocks: [shown],
          events: [],
          notes: [],
          archives: [],
          turn: { turn: "agent", since: null },
          undelivered: [],
          sends: [],
          nudges: [],
          stale: null,
          changes: { opened: true, entries: [] },
        }),
  ) as unknown as typeof fetch
  const host = win.document.createElement("div")
  win.document.body.appendChild(host)
  dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
  await tick()
}

const $ = (selector: string) => win.document.querySelector(selector)
const chevron = (title: string) =>
  $(
    `button[aria-label="Collapse ${title}"], button[aria-label="Open ${title}"]`,
  ) as unknown as HTMLButtonElement | null
const section = (id: string) => $(`#${id}`)?.closest(".md-section")
const isClosed = (id: string) => section(id)?.hasAttribute("data-closed")

const doc = [h(2, "Findings"), p("one"), h(3, "Sizes"), p("two"), h(2, "Rollout"), p("three")]

describe("collapsible headings", () => {
  test("a heading closes down to the next one of its level, and stays closed", async () => {
    await show(block(doc))
    chevron("Findings")?.click()
    expect(isClosed("findings")).toBe(true)
    expect(section("findings")?.textContent).toContain("Sizes")
    expect(section("findings")?.textContent).not.toContain("Rollout")

    await show(block(doc))
    expect(isClosed("findings")).toBe(true)
    expect(isClosed("rollout")).toBe(false)
  })

  test("a renamed heading opens again", async () => {
    await show(block(doc))
    chevron("Rollout")?.click()
    await show(block([...doc.slice(0, 4), h(2, "Release"), p("three")]))
    expect(isClosed("release")).toBe(false)
  })

  test("shift-click closes every heading of that level", async () => {
    await show(block(doc))
    chevron("Findings")?.dispatchEvent(
      new win.MouseEvent("click", { bubbles: true, shiftKey: true }) as unknown as Event,
    )
    expect([isClosed("findings"), isClosed("rollout"), isClosed("sizes")]).toEqual([
      true,
      true,
      false,
    ])
  })

  test("an open question stays; a heading with only a question has no chevron", async () => {
    const interactive = {
      type: "ask",
      question: "Which zoom?",
      multi: false,
      allowText: false,
      options: [{ id: "a", label: "Up to 14", recommended: false }],
    }
    await show(
      block([h(2, "Order"), p("steps"), h(2, "Question"), ask], {
        interactive,
        fingerprint: "v1",
      }),
    )
    expect(chevron("Question")).toBeNull()

    await show(block([h(2, "Order"), p("steps"), ask], { interactive, fingerprint: "v1" }))
    chevron("Order")?.click()
    const kept = section("order")?.querySelector(".md-keep")
    expect(kept?.textContent).toContain("Which zoom?")
  })

  test("a closed section counts its comments and what changed, until it is opened", async () => {
    const comment = {
      id: "t",
      anchor: "part:paragraph:2:Sizes",
      status: "open",
      quote: "two",
      comments: [{ id: "c", author: "user", text: "why?", at: "2026-12-21T10:00:00Z" }],
    }
    await show(block(doc, { comments: [comment] }))
    chevron("Findings")?.click()
    expect(section("findings")?.querySelector(".md-section-meta")?.textContent).toBe("1 comment")

    const changed = doc.map((n, i) => (i === 3 ? p("two, rewritten") : n))
    await show(block(changed, { version: 2 }))
    expect(section("findings")?.querySelector(".md-section-meta")?.textContent).toContain(
      "1 updated",
    )
    // Not read while what changed is still hidden.
    expect($('[data-change="b"]')?.hasAttribute("data-read-hold")).toBe(true)
    chevron("Findings")?.click()
    chevron("Findings")?.click()
    expect(section("findings")?.querySelector(".md-section-meta")?.textContent).toBe("")
  })

  test("a # link opens the sections around its target", async () => {
    await show(block(doc))
    chevron("Sizes")?.click()
    chevron("Findings")?.click()
    ;($("#sizes .md-anchor") as unknown as HTMLElement).click()
    expect(isClosed("findings")).toBe(false)
  })

  test("a jump to the block opens what changed in it", async () => {
    await show(block(doc))
    chevron("Rollout")?.click()
    await show(block([...doc.slice(0, 5), p("new plan")], { version: 2 }))
    jumpToBlock("b")
    expect(isClosed("rollout")).toBe(false)
  })
})

afterAll(() => {
  globalThis.CustomEvent = realCustomEvent
  restore()
})
