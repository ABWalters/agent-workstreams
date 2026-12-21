// Mermaid diagrams. A fenced ```mermaid block in a Markdown block is rendered here with Pele when
// the block is written, so an invalid diagram is rejected with Pele's message and the SVG is
// stored in the block's tree. The viewer only inserts that SVG; it never loads a renderer.
import { PeleError, render } from "pele"
import { unsafeSvg } from "../shared/diagram.ts"

export const MAX_DIAGRAM_CHARS = 20_000

export type Diagram = { svg: string } | { problem: string; line: number }

// `line` is Pele's line within the diagram source (1-based), or 0 when there is no position.
export function renderDiagram(source: string): Diagram {
  if (source.length > MAX_DIAGRAM_CHARS) {
    return { problem: `is over ${MAX_DIAGRAM_CHARS} characters`, line: 0 }
  }
  try {
    // responsive: false keeps the diagram at its natural size; a wide one scrolls in its frame
    // instead of shrinking the text.
    const { svg } = render(source, { responsive: false, limit: MAX_DIAGRAM_CHARS })
    const unsafe = unsafeSvg(svg)
    return unsafe ? { problem: `rendered SVG ${unsafe}`, line: 0 } : { svg }
  } catch (error) {
    if (error instanceof PeleError) return { problem: error.message, line: error.line }
    throw error
  }
}
