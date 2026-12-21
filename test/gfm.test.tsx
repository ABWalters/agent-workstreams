import { beforeAll, describe, expect, test } from "bun:test"
import { Window } from "happy-dom"
import { markdownWarning } from "../src/mdx/limits.ts"
import { BlockError, describeBlock } from "../src/mdx/mdx.ts"
import { linkKind } from "../src/shared/links.ts"

// Renders GitHub-flavoured Markdown through the real parser and viewer, then reads the DOM back.
const win = new Window({ url: "http://hub.test/w/ws" })
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Node: win.Node,
  location: win.location,
  EventSource: undefined,
})

let Blocks: typeof import("../src/ui/render/Tree.tsx").Blocks
let render: typeof import("solid-js/web").render
beforeAll(async () => {
  Blocks = (await import("../src/ui/render/Tree.tsx")).Blocks
  render = (await import("solid-js/web")).render
})

function page(mdx: string, id = "b"): HTMLElement {
  const container = win.document.createElement("div")
  win.document.body.appendChild(container)
  const { tree } = describeBlock(id, mdx)
  const ctx = {
    workstream: "ws",
    block: { id },
    actions: {},
    assetUrl: (name: string) => `/api/w/ws/assets/${name}`,
  }
  render(() => <Blocks node={tree} ctx={ctx as never} />, container as unknown as Element)
  return container as unknown as HTMLElement
}

describe("GFM constructs", () => {
  test("a table has a header row and column alignment", () => {
    const el = page("| Name | Cost |\n|:--|--:|\n| a | **2** |")
    expect(el.querySelectorAll("th")).toHaveLength(2)
    expect(el.querySelectorAll("td")).toHaveLength(2)
    expect((el.querySelectorAll("th")[1] as HTMLElement).style.textAlign).toBe("right")
    expect(el.querySelector("td strong")?.textContent).toBe("2")
  })

  test("a task list shows done and open items, with nesting", () => {
    const el = page("- [x] shipped\n- [ ] open\n  - [x] inner")
    const marks = [...el.querySelectorAll('[role="img"]')].map((n) => n.getAttribute("aria-label"))
    expect(marks).toEqual(["Done", "Not done", "Done"])
    expect(el.querySelectorAll("ul ul")).toHaveLength(1)
  })

  test("strikethrough, inline code, hard breaks and a rule", () => {
    const el = page("~~old~~ new `x` one\\\ntwo\n\n---")
    expect(el.querySelector("del")?.textContent).toBe("old")
    expect(el.querySelector("code")?.textContent).toBe("x")
    expect(el.querySelector("br")).not.toBeNull()
    expect(el.querySelector("hr")).not.toBeNull()
  })

  test("blockquotes and nested ordered lists", () => {
    const el = page("> quoted\n\n1. a\n   1. b\n2. c")
    expect(el.querySelector("blockquote")?.textContent).toContain("quoted")
    expect(el.querySelectorAll("ol ol")).toHaveLength(1)
  })

  test("a fenced code block keeps its text", () => {
    const el = page("```ts\nconst a = 1\n```")
    expect(el.textContent).toContain("const")
    expect(el.querySelector("figure")).not.toBeNull()
  })

  test("headings get anchors, and a repeated heading a new one", () => {
    const el = page("## Hello, World!\n\n## Hello, World!")
    const ids = [...el.querySelectorAll("h3")].map((h) => h.id)
    expect(ids).toEqual(["b:hello-world", "b:hello-world-1"])
    expect(el.querySelector('h3 a[href="#b:hello-world"]')).not.toBeNull()
  })

  test("heading ids are unique in a block, across blocks, and #slug links follow them", () => {
    const a = page("## A\n\n## A\n\n## A-1\n\nSee [first](#a) and [third](#a-1).", "one")
    const ids = [...a.querySelectorAll("h3")].map((h) => h.id)
    expect(new Set(ids).size).toBe(3)
    expect(a.querySelector('p a[href="#one:a"]')).not.toBeNull()
    const b = page("## A", "two")
    expect(b.querySelector("h3")?.id).toBe("two:a")
  })

  test("footnotes link both ways and number by first use", () => {
    const el = page("A[^b] and B[^a] and A again[^b].\n\n[^a]: second\n\n[^b]: first", "blk")
    const refs = [...el.querySelectorAll("sup a")].map((a) => a.getAttribute("href"))
    expect(refs).toEqual(["#fn-blk-1", "#fn-blk-2", "#fn-blk-1"])
    const items = el.querySelectorAll("section li")
    expect(items[0]?.textContent).toContain("first")
    expect(el.querySelector("#fn-blk-1")).not.toBeNull()
    expect(el.querySelector('a[href="#fnref-blk-1-2"]')).not.toBeNull()
  })

  test("reference-style links resolve", () => {
    const el = page("[docs][d]\n\n[d]: https://example.com/docs")
    expect(el.querySelector("a")?.getAttribute("href")).toBe("https://example.com/docs")
  })

  test("a Markdown image names an uploaded picture; remote images are refused", () => {
    const el = page("![A chart](4f2a9c0b1d3e.png)")
    expect(el.querySelector("img")?.getAttribute("src")).toBe("/api/w/ws/assets/4f2a9c0b1d3e.png")
    expect(describeBlock("b", "![x](4f2a9c0b1d3e.png)").assets).toEqual(["4f2a9c0b1d3e.png"])
    expect(() => describeBlock("b", "![x](https://example.com/a.png)", { limits: true })).toThrow(
      /uploaded picture/,
    )
  })

  test("a stored remote image still loads on a read, shown as its alt text", () => {
    const el = page("Before ![chart](https://example.com/chart.png) after")
    expect(el.querySelector("img")).toBeNull()
    expect(el.textContent).toContain("Before chart after")
    expect(describeBlock("b", "![x](https://example.com/a.png)").assets).toEqual([])
  })
})

describe("links", () => {
  test("external links open a new tab and are not given the opener", () => {
    const a = page("[x](https://example.com/a)").querySelector("a") as HTMLAnchorElement
    expect(a.getAttribute("target")).toBe("_blank")
    expect(a.getAttribute("rel")).toBe("noopener noreferrer")
  })

  test("anchors, in-app paths and mail stay in the tab", () => {
    const el = page("[a](#top) [w](/w/other) [m](mailto:a@example.com)")
    for (const a of el.querySelectorAll("a")) {
      expect(a.getAttribute("target")).toBeNull()
    }
  })

  test("an absolute link to another origin and a protocol-relative one are external", () => {
    expect(linkKind("//evil.example/x", "http://hub.test")).toBe("external")
    expect(linkKind("http://hub.test/w/a", "http://hub.test")).toBe("app")
    expect(linkKind("/w/a", "http://hub.test", true)).toBe("external")
    expect(linkKind("#x", "http://hub.test", true)).toBe("anchor")
  })

  test("javascript:, data: and vbscript: links are text, not links", () => {
    const el = page(
      "[a](javascript:alert(1)) [b](data:text/html,x) [c](vbscript:x) [d](JaVa\tScript:1)",
    )
    expect(el.querySelector("a")).toBeNull()
    expect(el.innerHTML).not.toMatch(/javascript:|vbscript:|data:/i)
  })

  test("links inside a Decision and a Notification are links too", () => {
    const el = page(
      '<Decision question="Q" by="a" at="2026-01-01T00:00:00Z">Use [the plan](https://example.com/p)</Decision>\n\n<Notification>See [log](https://example.com/l)</Notification>',
    )
    const links = [...el.querySelectorAll("a")]
    expect(links).toHaveLength(2)
    expect(links.every((a) => a.getAttribute("target") === "_blank")).toBe(true)
  })
})

describe("alerts", () => {
  for (const kind of ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]) {
    test(`> [!${kind}] is a titled callout`, () => {
      const el = page(`> [!${kind}]\n> Body with **bold**.`)
      const aside = el.querySelector("aside")
      expect(aside?.getAttribute("data-alert")).toBe(kind.toLowerCase())
      expect(aside?.textContent).toContain(kind[0] + kind.slice(1).toLowerCase())
      expect(aside?.textContent).toContain("Body with bold.")
      expect(aside?.textContent).not.toContain("[!")
      expect(aside?.querySelector("svg")).not.toBeNull()
    })
  }

  test("a plain blockquote and an unknown marker stay quotes", () => {
    const el = page("> plain\n\n> [!NOPE]\n> x")
    expect(el.querySelector("aside")).toBeNull()
    expect(el.querySelectorAll("blockquote")).toHaveLength(2)
  })
})

describe("<details>", () => {
  const body =
    "<details>\n<summary>More **detail**</summary>\n\nHidden [link](https://e.com)\n\n- one\n\n</details>"

  test("renders a native collapsible with markdown inside", () => {
    const d = page(body).querySelector("details") as HTMLDetailsElement
    expect(d.hasAttribute("open")).toBe(false)
    expect(d.querySelector("summary strong")?.textContent).toBe("detail")
    expect(d.querySelector("a")?.getAttribute("href")).toBe("https://e.com")
    expect(d.querySelector("li")?.textContent).toContain("one")
  })

  test("open starts it open", () => {
    expect(
      page(body.replace("<details>", "<details open>"))
        .querySelector("details")
        ?.hasAttribute("open"),
    ).toBe(true)
  })

  test("the summary is optional", () => {
    const d = page("<details>\n\nbody\n\n</details>").querySelector("summary")
    expect(d?.textContent).toContain("Details")
  })

  test("only allow-listed tags and attributes are accepted", () => {
    expect(() => describeBlock("b", "<script>alert(1)</script>")).toThrow(BlockError)
    expect(() => describeBlock("b", '<details onclick="x">\n\nx\n\n</details>')).toThrow(
      /takes only open/,
    )
    expect(() => describeBlock("b", '<br style="x" />')).toThrow(/no attributes/)
    expect(() => describeBlock("b", '<iframe src="x"></iframe>')).toThrow(/not an allowed/)
    expect(() => describeBlock("b", '<img src="x" onerror="alert(1)" />')).toThrow(/not an allowed/)
    expect(() => describeBlock("b", "<summary>x</summary>")).toThrow(/inside <details>/)
  })

  test("no Ask or Steps inside a collapsible", () => {
    const ask = '<details>\n\n<Ask question="Q?">\n<Option id="a">A</Option>\n</Ask>\n\n</details>'
    expect(() => describeBlock("b", ask)).toThrow(/cannot sit inside <details>/)
  })

  test("br, kbd, sub and sup render inline", () => {
    const el = page("a<br />b <kbd>Ctrl</kbd> H<sub>2</sub>O x<sup>2</sup>")
    for (const tag of ["br", "kbd", "sub", "sup"]) expect(el.querySelector(tag)).not.toBeNull()
  })
})

describe("script never survives", () => {
  test("script, handlers and javascript: in every construct", () => {
    const hostile = [
      "<script>alert(1)</script>",
      '<img src=x onerror="alert(1)" />',
      "[x](javascript:alert(1))",
      "> [!NOTE]\n> [x](javascript:alert(1))",
      "![x](javascript:alert(1))",
    ]
    for (const mdx of hostile) {
      try {
        const html = page(mdx).innerHTML
        expect(html).not.toMatch(/<script|onerror|href="javascript/i)
      } catch (e) {
        expect(e).toBeInstanceOf(BlockError)
      }
    }
  })
})

describe("the markdown length warning", () => {
  const long = (n: number) => `${"word ".repeat(n)}\n`
  test("code, tables and details do not count towards it", () => {
    const code = `\`\`\`ts\n${"const a = 1\n".repeat(60)}\`\`\`\n`
    const table = `${"| a | b |\n".repeat(40)}`
    const details = `<details>\n<summary>s</summary>\n\n${long(400)}\n</details>\n`
    expect(markdownWarning("b", `Intro.\n\n${code}\n${table}\n${details}`)).toBeNull()
    expect(
      markdownWarning("b", `Intro.\n\n\`\`\`mermaid\n${"A --> B\n".repeat(80)}\`\`\``),
    ).toBeNull()
  })
  test("long prose still warns", () => {
    expect(markdownWarning("b", long(400))).toContain("soft limit")
  })
})
