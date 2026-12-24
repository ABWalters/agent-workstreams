// A diagram as a renderer without CSS variables draws it.
import { expect, test } from "bun:test"
import { flattenSvg, svgSize } from "@threadwrangler/core"
import { renderDiagram } from "../packages/pages/src/mermaid.ts"

const THEME = { vars: { "--pele-line": "#111111" }, font: "Sans" }

const KINDS = [
  "flowchart LR\n A[Start] --> B{Ok?}\n B -.no.-> C[(Store)]\n subgraph S\n C ==> D\n end",
  "sequenceDiagram\n A->>B: post\n Note over B: hold\n B-->>A: ack",
  "stateDiagram-v2\n [*] --> Idle\n Idle --> [*]",
  'pie\n "a" : 40\n "b" : 60',
]

test("a rendered diagram keeps no CSS variable or style, and takes the client's colours", () => {
  for (const source of KINDS) {
    const rendered = renderDiagram(source)
    if (!("svg" in rendered)) throw new Error(rendered.problem)
    const flat = flattenSvg(rendered.svg, THEME)
    expect(flat).not.toContain("var(")
    expect(flat).not.toContain("style=")
    expect(flat).toContain('font-family="Sans"')
    expect(svgSize(flat)?.width).toBeGreaterThan(0)
  }
  const line = renderDiagram(KINDS[0] as string)
  expect(flattenSvg("svg" in line ? line.svg : "", THEME)).toContain('stroke="#111111"')
})

test("a variable nobody sets falls back, and a viewBox gives the size", () => {
  const svg = '<svg viewBox="0 0 20 10"><path fill="var(--a,var(--b,#fff))"/></svg>'
  expect(flattenSvg(svg, THEME)).toContain('fill="#fff"')
  expect(svgSize(svg)).toEqual({ width: 20, height: 10 })
})
