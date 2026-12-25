// The nodes a block's tree is made of, as the hub stores them (packages/pages). On the wire a tree
// is a loose `TreeNode`; a client that draws one reads it as a `PageNode` and switches on `type`.

import type { DiffFileView, Tok } from "./code.ts"
import type { TreeNode } from "./types.ts"

type Parent<T extends string> = { type: T; children: PageNode[] }
type Leaf<T extends string> = { type: T; value: string }
export type Align = "left" | "right" | "center" | null
export type AlertKind = "note" | "tip" | "important" | "warning" | "caution"
export type Attribute = { name: string; value: string | null }

export type PageNode =
  | Parent<"root">
  | Parent<"paragraph">
  | (Parent<"heading"> & { depth: number; id?: string })
  | (Parent<"list"> & { ordered?: boolean; start?: number | null; spread?: boolean })
  | (Parent<"listItem"> & { checked?: boolean | null; spread?: boolean })
  | (Parent<"table"> & { align?: Align[] })
  | Parent<"tableRow">
  | Parent<"tableCell">
  | Parent<"blockquote">
  | (Parent<"alert"> & { kind: AlertKind })
  | { type: "thematicBreak" }
  | {
      type: "codeBlock"
      n: number
      lang: string
      title?: string
      start: number
      hl: number[]
      lines: Tok[][]
    }
  | { type: "diffBlock"; n: number; title?: string; fold: string[]; files: DiffFileView[] }
  // `narrow` is the same diagram laid out for a phone, when `svg` is wider than one.
  | { type: "mermaid"; value: string; svg: string; narrow?: string }
  // A ```gherkin fence, set as requirements: rules, their scenarios, their steps.
  | Parent<"requirements">
  | Parent<"reqRule">
  | Parent<"reqRuleTitle">
  | Parent<"reqNote">
  | Parent<"reqScenario">
  | Parent<"reqScenarioTitle">
  // `was` is added by a client's diff, when the keyword changed.
  | (Parent<"reqStep"> & { kw: string; was?: string })
  // The fence inside a <Message>, kept as written.
  | (Leaf<"code"> & { lang?: string | null })
  | Leaf<"text">
  | Leaf<"inlineCode">
  | { type: "break" }
  | Parent<"strong">
  | Parent<"emphasis">
  | Parent<"delete">
  | (Parent<"link"> & { url: string; title?: string | null })
  | { type: "image"; url: string; asset?: string; alt?: string | null; title?: string | null }
  | { type: "footnoteReference"; n: number; ref: string; target: string }
  | Parent<"footnotes">
  | (Parent<"footnoteItem"> & { n: number; id: string; backs: string[] })
  // A component or an allowed HTML tag, by `name`.
  | (Parent<"mdxJsxFlowElement"> & { name: string; attributes: Attribute[] })
  | (Parent<"mdxJsxTextElement"> & { name: string; attributes: Attribute[] })
  // A ```timeline fence: the column names (none, or two), then a row for each time.
  | Parent<"timeline">
  | Parent<"tlTrack">
  | Parent<"tlRow">
  | Parent<"tlTime">
  | Parent<"tlAll">
  | (Parent<"tlCell"> & { track: number })
  | Parent<"tlWhat">
  | Parent<"tlResult">
  // Added by a client's diff of two versions (core's tree-diff), never stored.
  | Parent<"ins">
  | Parent<"del">

export type NodeType = PageNode["type"]

// Every type above, for a client to check what it draws. The compiler keeps the two lists equal.
const TYPES: Record<NodeType, true> = {
  root: true,
  paragraph: true,
  heading: true,
  list: true,
  listItem: true,
  table: true,
  tableRow: true,
  tableCell: true,
  blockquote: true,
  alert: true,
  thematicBreak: true,
  codeBlock: true,
  diffBlock: true,
  mermaid: true,
  requirements: true,
  reqRule: true,
  reqRuleTitle: true,
  reqNote: true,
  reqScenario: true,
  reqScenarioTitle: true,
  reqStep: true,
  timeline: true,
  tlTrack: true,
  tlRow: true,
  tlTime: true,
  tlAll: true,
  tlCell: true,
  tlWhat: true,
  tlResult: true,
  code: true,
  text: true,
  inlineCode: true,
  break: true,
  strong: true,
  emphasis: true,
  delete: true,
  link: true,
  image: true,
  footnoteReference: true,
  footnotes: true,
  footnoteItem: true,
  mdxJsxFlowElement: true,
  mdxJsxTextElement: true,
  ins: true,
  del: true,
}

// Null for a type this client does not know (a newer hub): draw its children instead.
export const pageNode = (node: TreeNode): PageNode | null =>
  Object.hasOwn(TYPES, node.type) ? (node as unknown as PageNode) : null

export const attrOf = (node: TreeNode, name: string): string | undefined =>
  node.attributes?.find((a) => a.name === name)?.value ?? undefined
