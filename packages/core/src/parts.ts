// The pieces of a block that take a comment of their own: each heading, paragraph, list item, table,
// code fence, diff, quote, callout, collapsible section, diagram, picture and card. Pure over the
// stored tree. A block with one piece has none: the block itself is the target.

import {
  type PartKind,
  partAnchor,
  type Tok,
  type TreeNode,
  tokText,
} from "@threadwrangler/contract"

export type BlockPart = {
  // The anchor a comment on this piece carries, with the heading it sits under.
  anchor: string
  kind: PartKind
  // The start of the piece's text, sent as the comment's quote.
  lead: string
}

const LEAD_MAX = 200

// Nodes that only hold pieces.
const CONTAINERS = new Set([
  "requirements",
  "reqRule",
  "reqScenario",
  "timeline",
  "tlRow",
  "tlCell",
])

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
  reqRuleTitle: "rule",
  reqNote: "paragraph",
  reqScenarioTitle: "scenario",
  reqStep: "step",
  tlWhat: "event",
  tlAll: "event",
  tlResult: "outcome",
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
    const lines = (node.lines as Tok[][] | undefined) ?? []
    text = lines.map((line) => line.map(tokText).join("")).join(" ")
  } else if (node.type === "reqStep") {
    text = `${node.kw} ${textOf(node)}`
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

export function partsOf(tree: TreeNode): Map<TreeNode, BlockPart> {
  const parts = new Map<TreeNode, BlockPart>()
  const counts: Partial<Record<PartKind, number>> = {}
  let heading = ""
  // Requirements name their own pieces: a scenario is under its rule, a step under its scenario.
  let rule = ""
  let scenario = ""
  // And a timeline's events are under their time.
  let time = ""

  const add = (node: TreeNode, kind: PartKind) => {
    const n = (counts[kind] ?? 0) + 1
    counts[kind] = n
    const lead = leadOf(node, kind)
    const under =
      kind === "heading" || kind === "rule"
        ? ""
        : node.type === "reqScenarioTitle"
          ? rule
          : node.type === "reqStep"
            ? scenario
            : node.type === "reqNote"
              ? rule
              : kind === "event" || kind === "outcome"
                ? time
                : heading
    if (kind === "rule") rule = lead
    if (kind === "scenario") scenario = lead
    const timed = node.type === "tlWhat" || node.type === "tlAll"
    parts.set(node, {
      anchor: partAnchor(kind, n, under),
      kind,
      lead: timed ? `${time} ${lead}` : lead,
    })
    if (kind === "heading") heading = lead
  }

  const walk = (node: TreeNode) => {
    if (node.type === "root") return each(node)
    if (node.type === "list") return each(node)
    if (CONTAINERS.has(node.type)) {
      const at = node.type === "tlRow" && node.children?.find((c) => c.type === "tlTime")
      if (at) time = clean(textOf(at))
      return each(node)
    }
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

const gone = (node: TreeNode): boolean =>
  node.type === "del" || (!!node.children?.length && node.children.every(gone))

// The pieces of a tree drawn with its changes marked, anchored as in the block's own tree: removed
// pieces take no comment, and do not shift the numbers of the ones that stayed.
export function comparedParts(shown: TreeNode, current: TreeNode): Map<TreeNode, BlockPart> {
  const now = [...partsOf(current).values()]
  const kept = [...partsOf(shown).keys()].filter((node) => !gone(node))
  return new Map(
    kept.flatMap((node, i) => {
      const part = now[i]
      return part ? [[node, part] as const] : []
    }),
  )
}
