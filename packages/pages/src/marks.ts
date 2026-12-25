// What the typeset fences (gherkin, timeline) share: a line's marks, and an error at a line.
import type { TreeNode } from "@threadwrangler/contract"

export class FenceError extends Error {
  // `line` counts from the first line of the source (1-based); 0 is the fence itself.
  constructor(
    readonly line: number,
    message: string,
  ) {
    super(message)
  }
}

const MARKS = /(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|`[^`]+`)/

// *Stars* make a word bold and `backticks` make code; the rest is plain words.
export function inline(text: string): TreeNode[] {
  return text.split(MARKS).flatMap((part, i): TreeNode[] => {
    if (!part) return []
    if (i % 2 === 0) return [{ type: "text", value: part }]
    if (part.startsWith("`")) return [{ type: "inlineCode", value: part.slice(1, -1) }]
    const stars = part.startsWith("**") ? 2 : 1
    return [{ type: "strong", children: [{ type: "text", value: part.slice(stars, -stars) }] }]
  })
}
