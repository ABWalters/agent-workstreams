import { afterEach, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test"
import { Window } from "happy-dom"
import { createSignal } from "solid-js"
import type { BlockView, GroupedAsk, Interactive } from "../src/shared/types.ts"
import type { Actions } from "../src/ui/actions.ts"

// The Asks group runs in a browser: a happy-dom window stands in for it. These tests drive the card
// the way a user does (taps, keys, an edge jump) and read the DOM back.
const win = new Window({ url: "http://hub.test/w/ws" })
// happy-dom's types are not the DOM lib's; the document is read through the lib's types from here on.
const doc = win.document as unknown as Document

// Other test files also set the globals; each test takes them back before it renders.
const takeWindow = () =>
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    Node: win.Node,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    location: win.location,
    EventSource: undefined,
  })
takeWindow()

let AskBlock: typeof import("../src/ui/components/Ask.tsx").AskBlock
let AskStack: typeof import("../src/ui/components/Ask.tsx").AskStack
let pageActions: typeof import("../src/ui/actions.ts").pageActions
let createDrafts: typeof import("../src/ui/drafts.ts").createDrafts
let render: typeof import("solid-js/web").render
let ASK_SELECT: string

beforeAll(async () => {
  AskBlock = (await import("../src/ui/components/Ask.tsx")).AskBlock
  AskStack = (await import("../src/ui/components/Ask.tsx")).AskStack
  pageActions = (await import("../src/ui/actions.ts")).pageActions
  createDrafts = (await import("../src/ui/drafts.ts")).createDrafts
  render = (await import("solid-js/web")).render
  ASK_SELECT = (await import("../src/ui/ask-selection.ts")).ASK_SELECT
})

beforeEach(() => {
  takeWindow()
  win.localStorage.clear()
  win.sessionStorage.clear()
})

afterEach(() => {
  doc.body.innerHTML = ""
})

type Stack = Extract<Interactive, { type: "asks" }>
type Option = { id: string; label: string; recommended: boolean }

const opt = (id: string, label: string, recommended = false): Option => ({ id, label, recommended })
const q = (id: string, question: string, options: Option[]): GroupedAsk => ({
  id,
  question,
  multi: false,
  allowText: false,
  options,
})

const QUESTIONS: GroupedAsk[] = [
  q("scope", "What ships in v1?", [
    opt("core", "Core only", true),
    opt("full", "Full set"),
    opt("trim", "Trimmed"),
  ]),
  q("date", "When?", [opt("june", "June"), opt("july", "July"), opt("aug", "August")]),
  q("palette", "Which palette?", [
    opt("blue", "Ink with one blue"),
    opt("ink", "Ink only"),
    opt("warm", "Warm paper"),
  ]),
  q("note", "How should a note show its type?", [
    opt("word", "A small word"),
    opt("dash", "Dashed line"),
    opt("none", "No mark"),
  ]),
]

// A block as the hub sends it. Each question's fingerprint covers its wording and options, so a
// reworded question is a new version of that question.
function blockOf(asks: GroupedAsk[] = QUESTIONS): BlockView {
  const interactive: Stack = { type: "asks", title: "Release", asks }
  return {
    id: "release",
    kind: "Asks",
    tree: { type: "root", children: [] },
    interactive,
    answered: false,
    chosen: [],
    changed: null,
    threads: [],
    version: 1,
    createdAt: "2026-12-21T10:00:00Z",
    updatedAt: "2026-12-21T10:00:00Z",
    questions: asks.map((a) => ({
      id: a.id,
      answered: false,
      chosen: [],
      fingerprint: `${a.id}:${a.question}:${a.options.map((o) => o.id).join(",")}`,
    })),
  } as unknown as BlockView
}

// Mounts the group on a page: drafts in storage, the page's own send as a spy.
function mountPage(initial: BlockView = blockOf()) {
  const drafts = createDrafts("ws", win.localStorage as unknown as Storage)
  const send = mock(() => {})
  const actions = pageActions(drafts, { run: send, busy: () => false })
  const [block, setBlock] = createSignal(initial)
  const host = doc.createElement("div")
  doc.body.appendChild(host)
  render(
    () => <AskStack block={block()} stack={block().interactive as Stack} actions={actions} />,
    host as unknown as Element,
  )
  return { host, send, setBlock, drafts }
}

const tick = async () => {
  for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0))
}

const tabs = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('[role="tab"]')]
const options = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>("[data-option]")]
const panel = (host: HTMLElement) => host.querySelector<HTMLElement>('[role="tabpanel"]')
const questionLine = (host: HTMLElement) => panel(host)?.querySelector("p")?.textContent
const button = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
    b.textContent?.trim().includes(text),
  )
const press = (target: HTMLElement, key: string) =>
  target.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true }) as unknown as Event)

describe("choosing with the keyboard", () => {
  test("Up and Down move between the options of a step, one at a time, and of a standalone question", async () => {
    const stepped = mountPage()
    const first = options(stepped.host)[0] as HTMLElement
    first.focus()
    press(first, "ArrowDown")
    expect(doc.activeElement).toBe(options(stepped.host)[1] as unknown as Element)
    doc.body.innerHTML = ""

    const lone = doc.createElement("div")
    doc.body.appendChild(lone)
    const ask = q("only", "Pick one?", [opt("a", "A"), opt("b", "B")])
    const block = { ...blockOf([ask]), kind: "Ask", answered: false } as unknown as BlockView
    const actions = pageActions(createDrafts("ws", win.localStorage as unknown as Storage), {
      run: () => {},
      busy: () => false,
    })
    render(
      () => <AskBlock block={block} ask={ask as never} actions={actions} />,
      lone as unknown as Element,
    )
    const [a, b] = options(lone)
    ;(a as HTMLElement).focus()
    press(a as HTMLElement, "ArrowDown")
    expect(doc.activeElement).toBe(b as unknown as Element)
  })
})

describe("an Asks group on the page", () => {
  test("one question at a time, and a pick does not move on by itself", async () => {
    const { host } = mountPage()
    expect(questionLine(host)).toBe("Question 1 of 4")
    expect(tabs(host)).toHaveLength(5)

    options(host)[1]?.click()
    await new Promise((r) => setTimeout(r, 450))
    expect(questionLine(host)).toBe("Question 1 of 4")
    expect(tabs(host)[0]?.dataset.state).toBe("drafted")

    button(host, "Next")?.click()
    await tick()
    expect(questionLine(host)).toBe("Question 2 of 4")
    expect(tabs(host)[1]?.getAttribute("aria-selected")).toBe("true")
  })

  test("keys: a digit picks, arrows step, and Enter in the typed answer goes on to the next open question", async () => {
    const { host, drafts } = mountPage()
    press(options(host)[0] as HTMLElement, "2")
    expect(drafts.answerFor("release", "scope")?.choice).toEqual(["full"])

    press(options(host)[0] as HTMLElement, "ArrowRight")
    await tick()
    expect(questionLine(host)).toBe("Question 2 of 4")

    // The number after the last option (3 options: 4) opens the typed answer.
    press(options(host)[0] as HTMLElement, "4")
    const input = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Your own answer"]')
    expect(input).not.toBeNull()
    if (!input) return
    input.value = "Early July"
    input.dispatchEvent(new win.Event("input", { bubbles: true }) as unknown as Event)
    press(input, "Enter")
    await tick()
    expect(questionLine(host)).toBe("Question 3 of 4")
    expect(drafts.answerFor("release", "date")?.text).toBe("Early July")
  })

  test("Review lists every answer, and its button posts the page's whole batch once", async () => {
    const { host, send, drafts } = mountPage()
    options(host)[1]?.click()
    tabs(host).at(-1)?.click()
    await tick()

    const rows = [...host.querySelectorAll<HTMLElement>("[data-review-row]")]
    expect(rows).toHaveLength(4)
    expect(rows[0]?.textContent).toContain("Full set")
    expect(rows[1]?.textContent).toContain("Not answered")

    const sendButton = button(host, "Send 1 answer")
    expect(sendButton).toBeDefined()
    sendButton?.click()
    expect(send).toHaveBeenCalledTimes(1)
    expect(drafts.answerFor("release", "scope")?.choice).toEqual(["full"])
  })

  test("the Next button reads Review on the last question; Back is off on the first", async () => {
    const { host } = mountPage()
    expect(button(host, "Back")?.disabled).toBe(true)
    tabs(host)[3]?.click()
    await tick()
    expect(button(host, "Review")).toBeDefined()
  })

  test("an edge-tab jump selects the named question and focuses its first option", async () => {
    const { host } = mountPage()
    doc.dispatchEvent(
      new win.CustomEvent(ASK_SELECT, {
        detail: { block: "release", question: "palette" },
      }) as unknown as Event,
    )
    await tick()
    expect(questionLine(host)).toBe("Question 3 of 4")
    const focused = doc.activeElement as HTMLElement | null
    expect(focused?.hasAttribute("data-option")).toBe(true)
    expect(focused?.textContent).toContain("Ink with one blue")
  })

  test("a question that changes while on screen re-renders in place with a Changed mark", async () => {
    const { host, setBlock } = mountPage()
    tabs(host)[2]?.click()
    await tick()

    const reworded = QUESTIONS.map((a) =>
      a.id === "palette" ? { ...a, question: "Which palette, now that dark mode ships?" } : a,
    )
    setBlock(blockOf(reworded))
    await tick()

    expect(questionLine(host)).toBe("Question 3 of 4")
    expect(panel(host)?.textContent).toContain("Changed")
    expect(panel(host)?.textContent).toContain("Which palette?")
    expect(tabs(host)[2]?.hasAttribute("data-changed")).toBe(true)

    // The mark clears once the user has been on the question and moves off it.
    button(host, "Next")?.click()
    await tick()
    expect(tabs(host)[2]?.hasAttribute("data-changed")).toBe(false)
  })

  test("removing the selected question hands the selection to the next one", async () => {
    const { host, setBlock } = mountPage()
    tabs(host)[1]?.click()
    await tick()
    setBlock(blockOf(QUESTIONS.filter((a) => a.id !== "date")))
    await tick()
    expect(questionLine(host)).toBe("Question 2 of 3")
    expect(panel(host)?.textContent).toContain("Which palette?")
  })
})

// A chat card: its own state, no page and no Review. Each question is sent on its own.
function cardActions(): Actions {
  const [choice, setChoice] = createSignal<Record<string, string[]>>({})
  const [sent, setSent] = createSignal<Record<string, boolean>>({})
  return {
    answer: (_block, question) => ({
      choice: choice()[question ?? ""] ?? [],
      text: "",
      locked: sent()[question ?? ""] === true,
      draft: false,
    }),
    pick: (_block, option, _multi, question) =>
      setChoice((cur) => ({ ...cur, [question ?? ""]: [option] })),
    other: () => {},
    setText: () => {},
    submitAnswer: (_block, question) => setSent((cur) => ({ ...cur, [question ?? ""]: true })),
    done: () => ({ on: false, locked: false, draft: false }),
    toggleDone: () => {},
  }
}

describe("an Asks group on a chat card", () => {
  test("has no Review step; each question is sent on its own, then the card collapses", async () => {
    const [block] = createSignal(blockOf())
    const actions = cardActions()
    const host = doc.createElement("div")
    doc.body.appendChild(host)
    render(
      () => <AskStack block={block()} stack={block().interactive as Stack} actions={actions} />,
      host as unknown as Element,
    )
    expect(tabs(host)).toHaveLength(4)

    for (const expected of ["Question 2 of 4", "Question 3 of 4", "Question 4 of 4"]) {
      options(host)[0]?.click()
      button(host, "Send answer")?.click()
      await tick()
      expect(questionLine(host)).toBe(expected)
    }
    options(host)[0]?.click()
    button(host, "Send answer")?.click()
    await tick()

    expect(host.querySelector('[role="tablist"]')).toBeNull()
    expect(host.textContent).toContain("4 of 4 sent")
  })
})
