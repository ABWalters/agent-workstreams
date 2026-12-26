import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test"
import { installDom } from "../testing/dom.ts"

// The page on a phone (a coarse pointer) and on a desktop, in a happy-dom window with the hub's
// routes mocked. `touch` flips the pointer media query the page reads.
let dom: ReturnType<typeof installDom>
let Page: typeof import("../src/ui/Page.tsx").Page
let draftsFor: typeof import("../src/ui/drafts.ts").draftsFor
let forgetDrafts: typeof import("../src/ui/drafts.ts").forgetDrafts
let render: typeof import("solid-js/web").render
let keyboardInsetOf: typeof import("../src/ui/viewport.ts").keyboardInsetOf
let isTap: typeof import("../src/ui/target.ts").isTap
let barState: typeof import("@threadwrangler/core").barState
let sendTip: typeof import("@threadwrangler/core").sendTip
let touch = true

beforeAll(async () => {
  dom = installDom("http://hub.test/thread/ws")
  Object.assign(globalThis, {
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  Object.assign(dom.win, {
    matchMedia: (query: string) => ({
      matches: query.includes("pointer: coarse") ? touch : false,
      addEventListener() {},
      removeEventListener() {},
    }),
  })
  Page = (await import("../src/ui/Page.tsx")).Page
  ;({ draftsFor, forgetDrafts } = await import("../src/ui/drafts.ts"))
  render = (await import("solid-js/web")).render
  ;({ keyboardInsetOf } = await import("../src/ui/viewport.ts"))
  ;({ isTap } = await import("../src/ui/target.ts"))
  ;({ barState, sendTip } = await import("@threadwrangler/core"))
})
afterAll(() => dom.restore())

const realFetch = globalThis.fetch
const NOW = "2026-12-21T10:00:00Z"
const text = (id: string, heading: string, body: string, comments: unknown[] = []) => ({
  id,
  kind: "Text",
  tree: {
    type: "root",
    children: [
      { type: "heading", depth: 2, children: [{ type: "text", value: heading }] },
      {
        type: "paragraph",
        children: [
          { type: "text", value: body },
          {
            type: "link",
            url: "https://example.test",
            children: [{ type: "text", value: "a link" }],
          },
        ],
      },
    ],
  },
  interactive: null,
  answered: false,
  chosen: [] as string[],
  changed: null,
  comments,
  version: 1,
  createdAt: NOW,
  updatedAt: NOW,
})
const ask = (answered: boolean) => ({
  id: "decide",
  kind: "Ask",
  fingerprint: "v1",
  tree: { type: "root", children: [{ type: "mdxJsxFlowElement", name: "Ask", children: [] }] },
  answered,
  chosen: answered ? ["a"] : [],
  changed: null,
  comments: [],
  version: 1,
  createdAt: NOW,
  updatedAt: NOW,
  interactive: {
    type: "ask" as const,
    question: "Which path?",
    multi: false,
    allowText: false,
    options: [{ id: "a", label: "Do A", recommended: false }],
  },
})

const sendOf = (state: "held" | "sent" | "undelivered", ackedAt: string | null = null) => ({
  id: "s1",
  at: new Date().toISOString(),
  state,
  holdUntil: state === "held" ? new Date(Date.now() + 60_000).toISOString() : null,
  sentAt: state === "held" ? null : new Date().toISOString(),
  ackedAt,
  items: [],
})

type Setup = { blocks: unknown[]; sends: unknown[]; others: boolean; finished: boolean }
let setup: Setup
const other = {
  thread: { id: "billing", title: "Billing", owner: null, state: "waiting" },
  turn: { turn: "you", since: null },
  needsYou: 2,
  changes: { opened: true, fresh: 0, updated: 0 },
  question: "Which plan?",
}

beforeEach(() => {
  touch = true
  setup = { blocks: [], sends: [], others: true, finished: false }
  globalThis.fetch = mock(async (url: string) => {
    const path = String(url)
    if (path === "/api/home")
      return Response.json({ home: setup.others ? [other] : [], sessions: [] })
    if (path.startsWith("/api/threads/ws"))
      return Response.json({
        thread: {
          id: "ws",
          title: "Work",
          state: setup.finished ? "finished" : "waiting",
          summary: "",
          owner: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
        blocks: setup.blocks,
        events: [],
        notes: [],
        archives: [],
        turn: { turn: "you", since: null },
        undelivered: [],
        changes: { opened: true, entries: [] },
        sends: setup.sends,
      })
    return new Response("{}", { status: 404 })
  }) as unknown as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
  forgetDrafts()
  dom.win.localStorage.clear()
  dom.win.document.body.innerHTML = ""
  dom.win.document.documentElement.style.overflow = ""
})

const tick = async () => {
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 5))
}
const doc = () => dom.win.document as unknown as Document
async function mountPage() {
  const host = doc().createElement("div") as HTMLElement
  doc().body.appendChild(host)
  const dispose = render(() => <Page id="ws" />, host as unknown as HTMLElement)
  await tick()
  return dispose
}
const nextActions = () =>
  [...doc().querySelectorAll("a")].filter((a) => a.getAttribute("aria-label")?.startsWith("Next:"))
const kindOf = () => doc().querySelector("[data-bar]")?.getAttribute("data-kind")
const clearActions = () =>
  [...doc().querySelectorAll("a")].filter((a) =>
    a.getAttribute("aria-label")?.startsWith("All clear"),
  )
const tap = (el: Element) => {
  fire(el, pointer("pointerdown", 20, 20))
  fire(el, pointer("pointerup", 20, 20))
}
// Dispatches a happy-dom event (typed as the DOM's) on an element.
const fire = (el: Element, event: unknown) => el.dispatchEvent(event as Event)
const pointer = (type: string, x: number, y: number) =>
  new dom.win.PointerEvent(type, { clientX: x, clientY: y, bubbles: true })
const labelled = (sel: string, t: string) =>
  [...doc().querySelectorAll<HTMLElement>(sel)].find((e) => e.getAttribute("aria-label") === t)
const byText = (sel: string, t: string) =>
  [...doc().querySelectorAll<HTMLElement>(sel)].find((e) => e.textContent?.includes(t))

describe("one bottom bar, one next action", () => {
  test("before a send, with an open question, the bar is the reply and offers no next action", async () => {
    setup.blocks = [ask(false)]
    const dispose = await mountPage()
    expect(nextActions()).toHaveLength(0)
    expect(kindOf()).toBe("answer")
    // The count is in the plus's place, not on the button, which still says it.
    expect(labelled("[data-slot=go]", "Answer 1 question")?.textContent).toBe("Answer")
    expect(doc().querySelector('[aria-label="1 question to answer"]')?.textContent).toBe("1")
    dispose()
  })

  test("an answer staged with a question still open: Next jumps on, Send sits beside it", async () => {
    setup.blocks = [ask(false), { ...ask(false), id: "second" }]
    const dispose = await mountPage()
    draftsFor("ws").pick("decide", "a", false)
    await tick()
    expect(kindOf()).toBe("step")
    expect(byText("[data-slot=go]", "Next")).toBeDefined()
    expect(labelled("[data-bar] button", "Send 1 answer")?.getAttribute("title")).toBe(
      "Sends: 1 answer",
    )
    expect(nextActions()).toHaveLength(0)
    dispose()
  })

  test("everything answered: the primary action is Send", async () => {
    setup.blocks = [ask(false)]
    const dispose = await mountPage()
    draftsFor("ws").pick("decide", "a", false)
    await tick()
    expect(kindOf()).toBe("send")
    expect(labelled("[data-slot=go]", "Send 1 answer")).toBeDefined()
    dispose()
  })

  test("the reply bar and the comment box are the same Composer, each with a mic and image input", async () => {
    setup.blocks = [ask(false)]
    const dispose = await mountPage()
    draftsFor("ws").startCompose("decide")
    await tick()
    const composers = [...doc().querySelectorAll("[data-composer]")]
    expect(composers).toHaveLength(2)
    for (const composer of composers) {
      expect(composer.querySelector('button[aria-label="Dictate"]')).not.toBeNull()
      expect(composer.querySelector('button[aria-label^="Attach an image"]')).not.toBeNull()
      expect(composer.querySelector('input[type="file"][accept="image/*"]')).not.toBeNull()
    }
    dispose()
  })

  test("a finished page takes a reply and still leads on", async () => {
    setup.blocks = [text("intro", "Intro", "Words")]
    setup.finished = true
    const dispose = await mountPage()
    expect(doc().querySelector('textarea[aria-label="Reply to the agent"]')).not.toBeNull()
    expect(kindOf()).toBe("next")
    expect(nextActions()).toHaveLength(1)
    setup.others = false
    dispose()
  })

  test("a finished page with nothing else waiting says Done · back to Home", async () => {
    setup.blocks = [text("intro", "Intro", "Words")]
    setup.finished = true
    setup.others = false
    const dispose = await mountPage()
    expect(kindOf()).toBe("home")
    expect(doc().querySelector("[data-slot=go]")?.textContent).toContain("Done · back to Home")
    expect(doc().querySelector('textarea[aria-label="Reply to the agent"]')).not.toBeNull()
    dispose()
  })

  for (const [name, sends] of [
    ["a held send", [sendOf("held")]],
    ["a send waiting on the agent", [sendOf("sent")]],
  ] as const) {
    test(`${name}: exactly one next action, in the bar, beside a collapsed reply`, async () => {
      setup.blocks = [text("intro", "Intro", "Words"), ask(true)]
      setup.sends = [...sends]
      const dispose = await mountPage()
      expect(nextActions()).toHaveLength(1)
      expect(nextActions()[0]?.textContent).toContain("Next")
      expect(kindOf()).toBe("next")
      expect(
        doc().querySelector<HTMLTextAreaElement>('textarea[aria-label="Reply to the agent"]')
          ?.placeholder,
      ).toBe("Reply…")
      expect(doc().querySelector("#sent a[href^='/thread/']")).toBeNull()
      dispose()
    })
  }

  test("a receipt with nothing open keeps one next action", async () => {
    setup.blocks = [text("intro", "Intro", "Words")]
    setup.sends = [sendOf("sent", NOW)]
    const dispose = await mountPage()
    expect(nextActions()).toHaveLength(1)
    dispose()
  })

  test("a send that was not delivered keeps the reply bar and shows no next action", async () => {
    setup.blocks = [ask(true)]
    setup.sends = [sendOf("undelivered")]
    const dispose = await mountPage()
    expect(nextActions()).toHaveLength(0)
    expect(kindOf()).toBe("send")
    expect(doc().querySelector<HTMLButtonElement>("[data-slot=go]")?.disabled).toBe(true)
    dispose()
  })

  test("nothing else needs the user: All clear and Back to Home, still one action", async () => {
    setup.others = false
    setup.blocks = [text("intro", "Intro", "Words")]
    setup.sends = [sendOf("sent")]
    const dispose = await mountPage()
    expect(nextActions()).toHaveLength(0)
    expect(kindOf()).toBe("home")
    expect(clearActions()).toHaveLength(1)
    expect(clearActions()[0]?.getAttribute("href")).toBe("/")
    dispose()
  })

  test("typing a reply brings Send back and the way on steps aside", async () => {
    setup.blocks = [text("intro", "Intro", "Words")]
    setup.sends = [sendOf("sent")]
    const dispose = await mountPage()
    draftsFor("ws").setReply("one more thing")
    await tick()
    expect(nextActions()).toHaveLength(0)
    expect(kindOf()).toBe("send")
    expect(labelled("[data-slot=go]", "Send your reply")).toBeDefined()
    dispose()
  })
})

describe("the folded page", () => {
  test("every block of a folded run sits inside the closed, inert fold", async () => {
    setup.blocks = [text("intro", "Pricing conflict in PR #19", "Words"), ask(true)]
    setup.sends = [sendOf("held")]
    const dispose = await mountPage()
    const fold = doc().querySelector(".fold-body")
    expect(fold?.classList.contains("open")).toBe(false)
    expect(fold?.hasAttribute("inert")).toBe(true)
    expect(fold?.getAttribute("aria-hidden")).toBe("true")
    const blocks = [...doc().querySelectorAll("[data-block]")]
    expect(blocks.length).toBe(2)
    for (const block of blocks) expect(fold?.contains(block)).toBe(true)
    dispose()
  })
})

const press = (el: Element) => {
  tap(el)
  ;(el as HTMLElement).click()
}
const popover = () => doc().querySelector<HTMLElement>("[data-popover]")
const paragraph = () => doc().querySelector("#block-intro .block-body p") as Element
const type = async (value: string) => {
  const box = popover()?.querySelector("textarea") as HTMLTextAreaElement
  box.value = value
  fire(box, new dom.win.Event("input", { bubbles: true }))
  await tick()
}

describe("commenting on touch", () => {
  beforeEach(() => {
    setup.blocks = [text("intro", "Intro", "Some words"), text("two", "Second", "More")]
  })

  test("a tap on prose opens the box with the keyboard; a second tap closes it", async () => {
    const dispose = await mountPage()
    expect(doc().querySelector('[aria-label="Comment on this block"]')).toBeNull()
    press(paragraph())
    await tick()
    expect(doc().activeElement).toBe(popover()?.querySelector("textarea") as Element)
    const targeted = [...doc().querySelectorAll('[data-targeted="true"]')]
    expect(targeted.map((el) => el.getAttribute("data-part"))).toEqual(["part:paragraph:1:Intro"])
    press(paragraph())
    await tick()
    expect(popover()).toBeNull()
    dispose()
  })

  test("a link, or a drag past 10 px, starts nothing", async () => {
    const dispose = await mountPage()
    press(doc().querySelector("#block-intro a") as Element)
    fire(paragraph(), pointer("pointerdown", 20, 20))
    fire(paragraph(), pointer("pointerup", 20, 60))
    ;(paragraph() as HTMLElement).click()
    await tick()
    expect(popover()).toBeNull()
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 3, t: 200 })).toBe(true)
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 3, t: 900 })).toBe(false)
    dispose()
  })

  test("typed text survives a tap elsewhere; Add holds it, with Edit and Remove", async () => {
    const dispose = await mountPage()
    press(paragraph())
    await tick()
    await type("Check this")
    press(doc().querySelector("#block-two .block-body p") as Element)
    await tick()
    expect(popover()?.querySelector("textarea")?.value).toBe("Check this")
    // Nor does a tap on the page's background, or Escape.
    fire(doc().body, pointer("pointerdown", 5, 5))
    fire(doc().body, new dom.win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    await tick()
    expect(popover()?.querySelector("textarea")?.value).toBe("Check this")
    byText("[data-popover] button", "Add comment")?.click()
    await tick()
    expect(popover()).toBeNull()
    const drafts = () =>
      draftsFor("ws")
        .state()
        .comments.map((c) => c.text)
    expect(drafts()).toEqual(["Check this"])
    press(paragraph())
    await tick()
    doc().querySelector<HTMLElement>('[aria-label="Edit comment"]')?.click()
    await tick()
    await type("Check this twice")
    byText("[data-popover] button", "Save")?.click()
    await tick()
    expect(drafts()).toEqual(["Check this twice"])
    doc().querySelector<HTMLElement>('[aria-label="Remove comment"]')?.click()
    await tick()
    expect(drafts()).toEqual([])
    dispose()
  })

  test("tapping an Ask option answers it and starts no comment", async () => {
    setup.blocks = [ask(false)]
    const dispose = await mountPage()
    press(doc().querySelector('#block-decide [role="radio"]') as Element)
    press(doc().querySelector('#block-decide [role="radiogroup"]') as Element)
    await tick()
    expect(popover()).toBeNull()
    expect(draftsFor("ws").state().compose).toBeNull()
    dispose()
  })
})

describe("commenting with a mouse", () => {
  test("keeps the hover +, and a pointer tap starts nothing", async () => {
    touch = false
    setup.blocks = [text("intro", "Intro", "Some words")]
    const dispose = await mountPage()
    expect(doc().querySelector('[aria-label="Comment on this paragraph"]')).not.toBeNull()
    press(paragraph())
    await tick()
    expect(popover()).toBeNull()
    dispose()
  })
})

describe("the keyboard inset", () => {
  test("is the part of the layout viewport the keyboard covers", () => {
    expect(keyboardInsetOf(800, { height: 500, offsetTop: 0 })).toBe(300)
    expect(keyboardInsetOf(800, { height: 500, offsetTop: 40 })).toBe(260)
    expect(keyboardInsetOf(800, { height: 800, offsetTop: 0 })).toBe(0)
    expect(keyboardInsetOf(800, null)).toBe(0)
  })
})

describe("the bar's state", () => {
  const counts = {
    answers: 0,
    done: 0,
    left: 0,
    comments: 0,
    approvals: 0,
    rejections: 0,
    skips: 0,
    marked: 0,
    reply: false,
  }
  const base = { open: 0, counts, finished: false, failed: false, sent: false, hasNext: false }
  test("one primary action per state", () => {
    expect(barState({ ...base, open: 2 }).kind).toBe("answer")
    expect(barState({ ...base, open: 2, counts: { ...counts, answers: 1 } })).toMatchObject({
      kind: "step",
      extra: "send",
    })
    // Something written makes Send the primary action even with questions open.
    expect(
      barState({
        ...base,
        open: 2,
        counts: { ...counts, comments: 1, approvals: 0, rejections: 0, skips: 0, marked: 0 },
      }).kind,
    ).toBe("send")
    expect(barState({ ...base, counts: { ...counts, answers: 1 } }).kind).toBe("send")
    expect(barState({ ...base, hasNext: true }).kind).toBe("next")
    expect(barState(base).kind).toBe("home")
    expect(barState({ ...base, failed: true })).toMatchObject({ kind: "send", disabled: true })
    expect(barState({ ...base, finished: true, open: 3, hasNext: true })).toMatchObject({
      kind: "next",
      reply: true,
    })
    const written = { ...base, finished: true, counts: { ...counts, reply: true } }
    expect(barState(written).kind).toBe("send")
  })
  test("after a reply the way on leads, and Answer sits beside it", () => {
    const replied = { ...base, open: 2, sent: true }
    expect(barState({ ...replied, hasNext: true })).toMatchObject({ kind: "next", extra: "answer" })
    expect(barState(replied)).toMatchObject({ kind: "home", extra: "answer" })
    // Answers staged since then are sent as usual.
    expect(barState({ ...replied, counts: { ...counts, answers: 1 } })).toMatchObject({
      kind: "step",
      extra: "send",
    })
    expect(barState({ ...replied, counts: { ...counts, reply: true } }).kind).toBe("send")
  })
  test("Send's tooltip names what goes", () => {
    expect(
      sendTip({
        ...counts,
        answers: 2,
        comments: 1,
        approvals: 0,
        rejections: 0,
        skips: 0,
        marked: 0,
        reply: true,
      }),
    ).toBe("Sends: 2 answers, 1 comment and your reply")
    expect(sendTip(counts)).toBe("Nothing to send")
  })
})
