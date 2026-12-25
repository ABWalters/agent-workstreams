import { beforeAll, describe, expect, test } from "bun:test"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { Window } from "happy-dom"

// The viewer runs in a browser: a happy-dom window stands in for it. These tests check what a
// hostile block can make the page do, by rendering it and reading the DOM back.
const win = new Window({ url: "http://hub.test/thread/ws" })
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Node: win.Node,
  location: win.location,
})
Object.assign(globalThis, { EventSource: undefined })

let Blocks: typeof import("../src/ui/render/Tree.tsx").Blocks
let Image: typeof import("../src/ui/components/Image.tsx").Image
let render: typeof import("solid-js/web").render

beforeAll(async () => {
  Blocks = (await import("../src/ui/render/Tree.tsx")).Blocks
  Image = (await import("../src/ui/components/Image.tsx")).Image
  render = (await import("solid-js/web")).render
})

// Renders one block's MDX the way the viewer does, into a fresh container.
function renderMdx(mdx: string): HTMLElement {
  const container = win.document.createElement("div")
  win.document.body.appendChild(container)
  const { tree } = describeBlock("b", mdx)
  // Actions are only used by Ask and ActionRequired; these blocks have none.
  const ctx = {
    thread: "ws",
    block: { id: "b" },
    actions: {},
    assetUrl: (name: string) => `/api/threads/ws/assets/${name}`,
  }
  render(() => <Blocks node={tree} ctx={ctx as never} />, container as unknown as Element)
  return container as unknown as HTMLElement
}

describe("links in a block", () => {
  test("a javascript: link renders as its text, with no link to run", () => {
    const page = renderMdx("[click me](javascript:alert(1))")
    expect(page.textContent).toContain("click me")
    expect(page.querySelector("a")).toBeNull()
    expect(page.innerHTML).not.toContain("javascript:")
  })

  test("obfuscated schemes are dropped too, and web, mail and in-page links are kept", () => {
    const page = renderMdx(
      [
        "[tab](java\tscript:alert(1))",
        "[data](data:text/html,<script>alert(1)</script>)",
        "[web](https://example.com/a)",
        "[mail](mailto:someone@example.com)",
        "[anchor](#block-x)",
      ].join("\n\n"),
    )
    const hrefs = [...page.querySelectorAll("a")].map((a) => a.getAttribute("href"))
    expect(hrefs).toEqual(["https://example.com/a", "mailto:someone@example.com", "#block-x"])
    expect(page.querySelector("script")).toBeNull()
  })
})

describe("inline SVG", () => {
  test("an SVG with script and handlers is shown as an image and runs nothing", () => {
    const container = win.document.createElement("div")
    win.document.body.appendChild(container)
    const svg = `<svg onload="alert(1)"><script>alert(2)</script><rect width="5" height="5"/></svg>`
    render(() => <Image svg={svg} alt="hostile" />, container as unknown as Element)
    expect(container.querySelector("script")).toBeNull()
    expect(container.querySelector("svg:not(.lucide)")).toBeNull()
    const img = container.querySelector("img")
    expect(img?.getAttribute("src")?.startsWith("data:image/svg+xml")).toBe(true)
    expect(img?.getAttribute("alt")).toBe("hostile")
  })
})

describe("a Decision's link", () => {
  test("a javascript: actedOn= is refused when the block is written", () => {
    expect(() =>
      describeBlock(
        "b",
        `<Decision question="Which?" by="you" at="2026-12-21T14:52" actedOn="javascript:alert(1)">Option B</Decision>`,
      ),
    ).toThrow(/actedOn= must be/)
  })

  test("an https actedOn= renders as a link", () => {
    const page = renderMdx(
      `<Decision question="Which?" by="you" at="2026-12-21T14:52" actedOn="https://example.com/c/1">Option B</Decision>`,
    )
    expect(page.querySelector("a")?.getAttribute("href")).toBe("https://example.com/c/1")
  })
})
