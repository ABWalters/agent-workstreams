// The lines of a file a comment anchor points at: the piece's own, or one line of a fence.
import type { TreeNode } from "@status-hub/contract"
import { partKey } from "@status-hub/contract"
import { partsOf } from "./parts.ts"

type Position = { start: { line: number }; end: { line: number } }

const span = (from: number, to: number) => (from === to ? `${from}` : `${from}-${to}`)

export function anchorLines(tree: TreeNode, anchor: string | undefined): string | undefined {
  if (!anchor) return undefined
  const fence = /^code:(\d+):(\d+)(?:-(\d+))?$/.exec(anchor)
  const key = partKey(anchor)
  const found: { at?: Position } = {}
  if (fence) {
    const walk = (node: TreeNode) => {
      if (node.type === "codeBlock" && node.n === Number(fence[1])) {
        found.at = node.position as Position
      }
      node.children?.forEach(walk)
    }
    walk(tree)
    if (!found.at) return undefined
    const open = found.at.start.line
    return span(open + Number(fence[2]), open + Number(fence[3] ?? fence[2]))
  }
  for (const [node, part] of partsOf(tree)) {
    if (partKey(part.anchor) === key) found.at = node.position as Position
  }
  // A file of one piece has no parts: the comment is on the piece itself.
  return found.at ? span(found.at.start.line, found.at.end.line) : undefined
}
