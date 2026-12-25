import { describe, expect, test } from "bun:test"
import { unsafeSvg } from "@threadwrangler/pages/diagram"
import { BlockError, describeBlock } from "@threadwrangler/pages/mdx"
import { MAX_DIAGRAM_CHARS } from "@threadwrangler/pages/mermaid"

const fence = (source: string) => `Flow in short:\n\n\`\`\`mermaid\n${source}\n\`\`\`\n`

function diagramOf(mdx: string): { type: string; svg?: string }[] {
  const { tree } = describeBlock("flow", mdx)
  return (tree.children ?? []) as { type: string; svg?: string }[]
}

describe("mermaid diagrams in Markdown", () => {
  test("a valid flowchart renders to SVG in the tree", () => {
    const node = diagramOf(fence("flowchart LR\n  A[Draft] --> B{Review}\n  B --> C[Done]")).find(
      (n) => n.type === "mermaid",
    )
    expect(node?.svg).toContain("pele-flowchart")
    expect(unsafeSvg(node?.svg ?? "")).toBeNull()
  })

  test("a sequence diagram renders too", () => {
    const node = diagramOf(
      fence("sequenceDiagram\n  Agent->>Hub: put_block\n  Hub-->>Agent: ok"),
    ).find((n) => n.type === "mermaid")
    expect(node?.svg).toContain("pele-sequence")
  })

  test("an invalid diagram is rejected, naming the block and Pele's line", () => {
    const error = (() => {
      try {
        describeBlock("flow", fence("flowchart LR\n  A -->"))
      } catch (e) {
        return e
      }
    })()
    expect(error).toBeInstanceOf(BlockError)
    expect((error as BlockError).message).toMatch(/^block "flow" line \d+: mermaid/)
    expect((error as BlockError).message).toContain("Parse error")
  })

  test("a diagram with no type is rejected", () => {
    expect(() => describeBlock("flow", fence("hello world"))).toThrow(/mermaid/)
  })

  test("a diagram over the size cap is rejected before rendering", () => {
    const big = `flowchart LR\n${"  A --> B\n".repeat(Math.ceil(MAX_DIAGRAM_CHARS / 10) + 1)}`
    expect(() => describeBlock("flow", fence(big))).toThrow(
      new RegExp(`over ${MAX_DIAGRAM_CHARS} characters`),
    )
  })

  test("a malicious label is neutralised: no script or handler reaches the SVG", () => {
    const source = [
      "flowchart LR",
      '  A["<img src=x onerror=alert(1)>"] --> B["<script>alert(1)</script>"]',
      '  B --> C["a < b & c"]',
      '  click A "javascript:alert(1)"',
    ].join("\n")
    const node = diagramOf(fence(source)).find((n) => n.type === "mermaid")
    expect(node?.svg).toBeDefined()
    expect(node?.svg).not.toMatch(/<\s*(script|img)\b/i)
    expect(node?.svg).not.toMatch(/\son[a-z]+\s*=/i)
    expect(node?.svg).not.toMatch(/javascript:/i)
    expect(unsafeSvg(node?.svg ?? "")).toBeNull()
  })

  test("the safety check flags real markup, not text", () => {
    expect(unsafeSvg("<svg><script>x()</script></svg>")).toContain("script")
    expect(unsafeSvg('<svg><rect onload="x()"/></svg>')).toContain("event handler")
    expect(unsafeSvg('<svg><a href="javascript:x()"/></svg>')).toContain("script or data URL")
    expect(unsafeSvg("<svg><text>onload=later &lt;script&gt;</text></svg>")).toBeNull()
  })
})

describe("diagrams on a phone", () => {
  const widthOf = (svg = "") => Number(/ width="([\d.]+)"/.exec(svg)?.[1])
  const drawn = (source: string) =>
    diagramOf(fence(source)).find((n) => n.type === "mermaid") as { svg: string; narrow?: string }

  test("a wide diagram is also drawn to fit, with ids of its own", () => {
    const node = drawn("flowchart LR\n  A[Customer] --> B[Order page] --> C[Packing] --> D[Home]")
    expect(widthOf(node.svg)).toBeGreaterThan(340)
    expect(widthOf(node.narrow)).toBeLessThanOrEqual(340)
    const ids = (svg = "") => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
    expect(ids(node.narrow).filter((id) => ids(node.svg).includes(id))).toEqual([])
  })

  test("a narrow one is drawn once", () => {
    expect(drawn("flowchart TD\n  A --> B").narrow).toBeUndefined()
  })
})

describe("the page's diagram style", () => {
  const svgOf = (source: string) =>
    (diagramOf(fence(source)).find((n) => n.type === "mermaid") as { svg: string }).svg
  const tagsOf = (svg: string, name: string) =>
    svg.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? []
  const markers = (svg: string) =>
    [...svg.matchAll(/class="pele-marker" d="([^"]*)"/g)].map((m) => m[1])

  test("shapes are grey without outlines, a decision is flat, and arrowheads are open", () => {
    const svg = svgOf("flowchart TD\n  A[Cold] --> B{Warmer?}\n  B -->|No| C[Call]")
    expect(tagsOf(svg, "polygon")).toHaveLength(1)
    expect(
      tagsOf(svg, "polygon")[0]
        ?.match(/points="([^"]*)"/)?.[1]
        ?.split(" "),
    ).toHaveLength(6)
    for (const shape of [
      ...tagsOf(svg, "polygon"),
      ...tagsOf(svg, "rect").filter((t) => t.includes("--_a")),
    ]) {
      expect(shape).toContain('fill="var(--_a)"')
      expect(shape).toContain('stroke="var(--_a)"')
    }
    expect(markers(svg).filter((d) => d?.endsWith("Z"))).toEqual([])
    expect(unsafeSvg(svg)).toBeNull()
  })

  test("a sequence names each side once, and sync and async arrows stay different", () => {
    const svg = svgOf("sequenceDiagram\n  Reader->>Library: sync\n  Reader-)Library: async")
    expect(svg.match(/>Library</g)).toHaveLength(1)
    const [sync = "", async = ""] = markers(svg)
    expect(sync.split("L").length).toBeGreaterThan(async.split("L").length)
  })

  test("the author's own colours still win", () => {
    const svg = svgOf("flowchart TD\n  A[Late] --> B[Done]\n  style A fill:#fdd,stroke:#900")
    const own = tagsOf(svg, "rect").find((t) => t.includes("#fdd"))
    expect(own).toMatch(/style="[^"]*fill:#fdd;stroke:#900/)
    expect(own).toContain('stroke-width="1.25"')
  })

  test("a class diagram keeps its arrowheads, which carry meaning", () => {
    expect(markers(svgOf("classDiagram\n  Animal <|-- Duck")).some((d) => d?.endsWith("Z"))).toBe(
      true,
    )
  })
})
