// The pieces of a block that take a comment of their own: each heading, paragraph, list item, table,
// code fence, diff, quote, callout, collapsible section, diagram, picture and card. Pure over the
// stored tree. A block with one piece has none: the block itself is the target.

import type { TreeNode } from "@status-hub/contract"
import { type PartKind, partAnchor } from "@status-hub/contract"

export type Part = {
  // The anchor a comment on this piece carries, with the heading it sits under.
  anchor: string
  kind: PartKind
  // The start of the piece's text, sent as the comment's quote.
  lead: string
}

const LEAD_MAX = 200

const KINDS: Record<string, PartKind> = {
  heading: "heading",
  paragraph: "paragraph",
  listItem: "item",
  table: "table",
  codeBlock: "code",
  diffBlock: "diff",
  blockquote: "quote",
  alert: "callout",
  mermaid: "diagram",
  image: "picture",
}

const textOf = (node: TreeNode): string => {
  if (typeof node.value === "string") return node.value
  const block = node.type === "root" || node.type === "table" || node.type === "tableRow"
  return (node.children ?? []).map(textOf).join(block || node.type === "list" ? " " : "")
}

const attr = (node: TreeNode, name: string) =>
  String(node.attributes?.find((a) => a.name === name)?.value ?? "")

const clean = (text: string) => text.replace(/\s+/g, " ").trim()

function leadOf(node: TreeNode, kind: PartKind): string {
  let text: string
  if (kind === "code") {
    const lines = (node.lines as { t?: string }[][] | undefined) ?? []
    text = lines.map((line) => line.map((tok) => tok.t ?? "").join("")).join(" ")
  } else if (kind === "item") {
    // A nested list has items of its own.
    text = textOf({ ...node, children: node.children?.filter((c) => c.type !== "list") })
  } else if (kind === "picture") {
    text = String(node.alt ?? "") || attr(node, "alt")
  } else {
    text = textOf(node) || attr(node, "question") || String(node.title ?? "")
  }
  const out = clean(text)
  return out.length > LEAD_MAX ? `${out.slice(0, LEAD_MAX - 1)}…` : out
}

export function partsOf(tree: TreeNode): Map<TreeNode, Part> {
  const parts = new Map<TreeNode, Part>()
  const counts: Partial<Record<PartKind, number>> = {}
  let heading = ""

  const add = (node: TreeNode, kind: PartKind) => {
    const n = (counts[kind] ?? 0) + 1
    counts[kind] = n
    const lead = leadOf(node, kind)
    const under = kind === "heading" ? "" : heading
    parts.set(node, { anchor: partAnchor(kind, n, under), kind, lead })
    if (kind === "heading") heading = lead
  }

  const walk = (node: TreeNode) => {
    if (node.type === "root") return each(node)
    if (node.type === "list") return each(node)
    if (node.type === "mdxJsxFlowElement") {
      if (node.name === "details") {
        add(node, "section")
        return each(node)
      }
      if (node.name === "summary") return
      return add(node, node.name === "Image" ? "picture" : "card")
    }
    const kind = KINDS[node.type]
    if (!kind) return
    // The summary's own paragraph is the section's header, not a piece.
    if (kind === "paragraph" && node.children?.some((c) => c.name === "summary")) return
    add(node, kind)
    if (kind === "item") for (const c of node.children ?? []) if (c.type === "list") each(c)
  }
  const each = (node: TreeNode) => {
    for (const child of node.children ?? []) walk(child)
  }

  walk(tree)
  return parts.size > 1 ? parts : new Map()
}
