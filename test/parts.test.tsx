import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import type { BlockView, Comment, TreeNode } from "@threadwrangler/contract"
import { anchorLabel, validAnchor } from "@threadwrangler/contract"
import { createPageComments, type Place, partsOf } from "@threadwrangler/core"
import { createSignal } from "solid-js"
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

const comment = (id: string, text: string, extra: Partial<Comment> = {}): Comment => ({
  id,
  at: "2026-01-01T10:00:00.000Z",
  text,
  status: "current",
  ...extra,
})

function mount(comments: Comment[] = []) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  const drafts = createDrafts("ws", localStorage)
  const block = {
    id: "plan",
    kind: "Text",
    tree: TREE,
    interactive: null,
    comments,
    changed: null,
  } as unknown as BlockView
  const [open, setOpen] = createSignal<Place | null>(null)
  const page = createPageComments({
    drafts,
    blocks: () => [block],
    finished: () => false,
    box() {},
    changed: () => setOpen(page.open()),
  })
  const ui = createPageUi({ comments: page, resolve: async () => {} }, open)
  dispose = render(
    () => (
      <BlockFrame
        thread="ws"
        block={block}
        assetUrl={(name) => name}
        actions={pageActions(drafts)}
        drafts={drafts}
        ui={ui}
        coarse={false}
      />
    ),
    host,
  )
  const part = (anchor: string) =>
    host.querySelector<HTMLElement>(`[data-part="${anchor}"]`) as HTMLElement
  return { host, drafts, part }
}

const mark = (el: Element) => el.querySelector<HTMLButtonElement>('button[aria-label*="comment"]')
const popover = () => document.querySelector<HTMLElement>("[data-popover]")

describe("commenting on a piece", () => {
  test('its "+" opens the popover, and the comment is counted at the piece', () => {
    const { host, drafts, part } = mount()
    const item = part("part:item:2:Rollout")
    item.querySelector<HTMLButtonElement>('[aria-label="Comment on this list item"]')?.click()
    expect(popover()?.querySelector("textarea")?.placeholder).toBe("Comment on this list item…")
    drafts.setComposeText("Which docs?")
    drafts.addComment()
    expect(popover()).toBeNull()
    expect(mark(item)?.getAttribute("aria-label")).toBe("1 comment, 1 pending")
    mark(item)?.click()
    expect(popover()?.textContent).toContain("Which docs?")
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

  test("comments on the whole block, or on a piece that is gone, are counted under the block", () => {
    const { host, part } = mount([
      comment("1", "On the whole plan"),
      comment("2", "On a lost piece", { anchor: "part:paragraph:9" }),
      comment("3", "On the callout", { anchor: "part:callout:1:Risks" }),
    ])
    mark(part("part:callout:1:Risks"))?.click()
    expect(popover()?.textContent).toContain("On the callout")
    expect(popover()?.textContent).not.toContain("On the whole plan")
    const marks = [...host.querySelectorAll<HTMLButtonElement>('button[aria-label="2 comments"]')]
    marks[0]?.click()
    expect(popover()?.textContent).toContain("On the whole plan")
    expect(popover()?.textContent).toContain("On a lost piece")
  })

  test("a comment shows the agent's answer, and Reply holds a reply to it", () => {
    const at = "2026-01-01T11:00:00.000Z"
    const { drafts, part } = mount([
      comment("t1", "Which queue?", {
        anchor: "part:callout:1:Risks",
        replies: [{ id: "r1", at, by: "agent", text: "The send queue." }],
      }),
    ])
    mark(part("part:callout:1:Risks"))?.click()
    expect(popover()?.textContent).toContain("The send queue.")
    const reply = [...(popover()?.querySelectorAll("button") ?? [])].find(
      (b) => b.textContent === "Reply",
    )
    reply?.click()
    drafts.setComposeText("Thanks")
    drafts.addComment()
    expect(popover()?.textContent).toContain("Thanks")
    expect(drafts.items()).toMatchObject([{ kind: "comment", replyTo: "t1", text: "Thanks" }])
  })
})
