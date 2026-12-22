import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import type { BlockView, Thread, TreeNode } from "@status-hub/contract"
import { anchorLabel, validAnchor } from "../src/shared/anchor.ts"
import { partsOf } from "../src/ui/parts.ts"
import { installDom } from "../testing/dom.ts"

// Comment targets: each piece of a long block takes its own comment.
const t = (value: string): TreeNode => ({ type: "text", value })
const p = (value: string): TreeNode => ({ type: "paragraph", children: [t(value)] })
const h = (value: string): TreeNode => ({ type: "heading", depth: 2, children: [t(value)] })
const li = (value: string, ...more: TreeNode[]): TreeNode => ({
  type: "listItem",
  children: [p(value), ...more],
})
const root = (...children: TreeNode[]): TreeNode => ({ type: "root", children })
const jsx = (name: string, ...children: TreeNode[]): TreeNode => ({
  type: "mdxJsxFlowElement",
  name,
  attributes: [],
  children,
})

const TREE = root(
  h("Rollout"),
  p("We ship on Monday."),
  { type: "list", children: [li("Freeze", { type: "list", children: [li("Docs")] })] },
  h("Risks"),
  { type: "alert", kind: "note", children: [p("Watch the queue.")] },
  { type: "blockquote", children: [p("As agreed.")] },
  { type: "table", children: [{ type: "tableRow", children: [] }] },
  jsx("details", jsx("summary", t("More")), p("Small print.")),
  { type: "codeBlock", n: 1, lines: [["run it"]] as unknown, lang: "sh" },
  { type: "mermaid", value: "flowchart LR" },
)

describe("the pieces of a block", () => {
  test("every heading, paragraph, item, table, fence, quote, callout, section and diagram", () => {
    const anchors = [...partsOf(TREE).values()].map((part) => part.anchor)
    expect(anchors).toEqual([
      "part:heading:1",
      "part:paragraph:1:Rollout",
      "part:item:1:Rollout",
      "part:item:2:Rollout",
      "part:heading:2",
      "part:callout:1:Risks",
      "part:quote:1:Risks",
      "part:table:1:Risks",
      "part:section:1:Risks",
      "part:paragraph:2:Risks",
      "part:code:1:Risks",
      "part:diagram:1:Risks",
    ])
    for (const anchor of anchors) expect(validAnchor(anchor)).toBe(true)
    expect(anchorLabel("part:item:2:Rollout")).toBe('list item 2 under "Rollout"')
  })

  test("a block of one piece has none: the block is the target", () => {
    expect(partsOf(root(p("Only this."))).size).toBe(0)
  })
})

let dom: ReturnType<typeof installDom>
let BlockFrame: typeof import("../src/ui/BlockFrame.tsx").BlockFrame
let createDrafts: typeof import("../src/ui/drafts.ts").createDrafts
let pageActions: typeof import("../src/ui/actions.ts").pageActions
let createPageUi: typeof import("../src/ui/target.ts").createPageUi
let render: typeof import("solid-js/web").render
let dispose: (() => void) | undefined

beforeAll(async () => {
  dom = installDom()
  ;({ BlockFrame } = await import("../src/ui/BlockFrame.tsx"))
  ;({ createDrafts } = await import("../src/ui/drafts.ts"))
  ;({ pageActions } = await import("../src/ui/actions.ts"))
  ;({ createPageUi } = await import("../src/ui/target.ts"))
  render = (await import("solid-js/web")).render
})
afterAll(() => dom.restore())
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.innerHTML = ""
  localStorage.clear()
})

const thread = (id: string, text: string, extra: Partial<Thread> = {}): Thread => ({
  id,
  at: "2026-01-01T10:00:00.000Z",
  text,
  status: "current",
  ...extra,
})

function mount(threads: Thread[] = []) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  const drafts = createDrafts("ws", localStorage)
  const block = {
    id: "plan",
    kind: "Text",
    tree: TREE,
    interactive: null,
    threads,
    changed: null,
  } as unknown as BlockView
  dispose = render(
    () => (
      <BlockFrame
        workstream="ws"
        block={block}
        assetUrl={(name) => name}
        actions={pageActions(drafts)}
        drafts={drafts}
        ui={createPageUi()}
        coarse={false}
      />
    ),
    host,
  )
  const part = (anchor: string) =>
    host.querySelector<HTMLElement>(`[data-part="${anchor}"]`) as HTMLElement
  return { host, drafts, part }
}

describe("commenting on a piece", () => {
  test('its "+" opens the box right under it, and the comment names it for the agent', () => {
    const { host, drafts, part } = mount()
    const item = part("part:item:2:Rollout")
    item.querySelector<HTMLButtonElement>('[aria-label="Comment on this list item"]')?.click()
    expect(item.querySelector("textarea")).not.toBeNull()
    expect(host.querySelectorAll("textarea")).toHaveLength(1)
    drafts.setComposeText("Which docs?")
    drafts.addComment()
    expect(item.textContent).toContain("Which docs?")
    expect(drafts.items()).toEqual([
      {
        kind: "comment",
        block: "plan",
        quote: "Docs",
        anchor: "part:item:2:Rollout",
        text: "Which docs?",
      },
    ])
    expect(host.querySelector('[aria-label="Comment on this block"]')).toBeNull()
  })

  test("comments on the whole block, or on a piece that is gone, still show under the block", () => {
    const { host, part } = mount([
      thread("1", "On the whole plan"),
      thread("2", "On a lost piece", { anchor: "part:paragraph:9" }),
      thread("3", "On the callout", { anchor: "part:callout:1:Risks" }),
    ])
    expect(part("part:callout:1:Risks").textContent).toContain("On the callout")
    const inPieces = [...host.querySelectorAll("[data-part]")].map((el) => el.textContent).join("")
    expect(inPieces).not.toContain("On the whole plan")
    expect(host.textContent).toContain("On the whole plan")
    expect(host.textContent).toContain("On a lost piece")
  })
})
