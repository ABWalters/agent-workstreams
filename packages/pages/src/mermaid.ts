// Mermaid diagrams. A fenced ```mermaid block in a Markdown block is rendered here with Pele when
// the block is written, so an invalid diagram is rejected with Pele's message and the SVG is
// stored in the block's tree. The viewer only inserts that SVG; it never loads a renderer.
import { PeleError, render } from "pele"
import { unsafeSvg } from "./diagram.ts"

export const MAX_DIAGRAM_CHARS = 20_000

// A phone page is about 340 wide, and 300 inside a diagram's frame. A drawing wider than that is
// also laid out to fit the page.
const PHONE = 340
const FRAMED = 300

export type Diagram = { svg: string; narrow?: string } | { problem: string; line: number }

// `line` is Pele's line within the diagram source (1-based), or 0 when there is no position.
export function renderDiagram(source: string): Diagram {
  if (source.length > MAX_DIAGRAM_CHARS) {
    return { problem: `is over ${MAX_DIAGRAM_CHARS} characters`, line: 0 }
  }
  try {
    // responsive: false keeps the diagram at its natural size; a wide one scrolls in its frame
    // instead of shrinking the text.
    const options = { responsive: false, limit: MAX_DIAGRAM_CHARS }
    const { svg, width } = render(source, options)
    // Both drawings can be in one page, so their ids must differ.
    const narrow =
      width > FRAMED
        ? render(source, { ...options, maxWidth: PHONE, padding: 2, idPrefix: "narrow-" }).svg
        : undefined
    const unsafe = unsafeSvg(svg) ?? (narrow ? unsafeSvg(narrow) : null)
    if (unsafe) return { problem: `rendered SVG ${unsafe}`, line: 0 }
    return { svg, ...(narrow ? { narrow } : {}) }
  } catch (error) {
    if (error instanceof PeleError) return { problem: error.message, line: error.line }
    throw error
  }
}
