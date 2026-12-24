// The collapsible sections of a block: each heading owns the siblings after it, up to the next
// heading of the same or a higher level. A section never leaves its block. Pure over the stored tree.

import { type BlockView, partKey, type TreeNode } from "@threadwrangler/contract"
import type { BlockPart } from "./parts.ts"

export type Section = {
  // Stable while the heading keeps its level and wording: a renamed heading opens again.
  key: string
  level: number
  title: string
  // Everything the section holds, subsections included, in page order.
  body: TreeNode[]
  // One hash per piece of the body, to tell what changed since it was closed.
  hashes: string[]
  // Whether closing it would hide anything: an open question alone stays visible.
  foldable: boolean
}

export type Piece = { heading: TreeNode; section: Section; children: Piece[] } | { node: TreeNode }

const ASKS = new Set(["Ask", "Asks", "ActionRequired", "Steps", "Message"])

// A question or step still waiting on the user: it shows even when its section is closed.
export const staysOpen = (node: TreeNode, block: Pick<BlockView, "answered">) =>
  !block.answered && !!node.name && ASKS.has(node.name)

const level = (node: TreeNode) => Number(node.depth ?? 2)
const textOf = (node: TreeNode): string =>
  typeof node.value === "string" ? node.value : (node.children ?? []).map(textOf).join("")

function hash(text: string): string {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

const walk = (node: TreeNode, visit: (n: TreeNode) => void) => {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

export function sectionsOf(tree: TreeNode, block: Pick<BlockView, "answered">) {
  const byHeading = new Map<TreeNode, Section>()
  const pieces = new Map<TreeNode, Piece[]>()
  const seen = new Map<string, number>()

  const hides = (node: TreeNode): boolean => {
    if (staysOpen(node, block)) return false
    const kids = node.children ?? []
    let asks = false
    walk(node, (n) => {
      asks ||= staysOpen(n, block)
    })
    return !asks || kids.some(hides)
  }

  // The pieces of one list of siblings: headings nest by level, footnotes stay outside.
  const arrange = (nodes: TreeNode[]) => {
    const out: Piece[] = []
    const stack: { section: Section; children: Piece[] }[] = []
    for (const node of nodes) {
      if (node.type === "footnotes") stack.length = 0
      const heading = node.type === "heading"
      if (heading) {
        while (stack.length && (stack.at(-1)?.section.level ?? 0) >= level(node)) stack.pop()
      }
      for (const open of stack) open.section.body.push(node)
      const into = stack.at(-1)?.children ?? out
      if (!heading) {
        into.push({ node })
        visit(node)
        continue
      }
      const title = textOf(node).trim()
      const name = `${level(node)}:${title}`
      const n = (seen.get(name) ?? 0) + 1
      seen.set(name, n)
      const section: Section = {
        key: `${name}:${n}`,
        level: level(node),
        title,
        body: [],
        hashes: [],
        foldable: false,
      }
      byHeading.set(node, section)
      const children: Piece[] = []
      into.push({ heading: node, section, children })
      stack.push({ section, children })
    }
    return out
  }
  // Containers (details, quotes) can hold headings of their own.
  const visit = (node: TreeNode) => {
    const kids = node.children ?? []
    if (kids.some((c) => c.type === "heading")) pieces.set(node, arrange(kids))
    else for (const child of kids) visit(child)
  }
  visit(tree)
  for (const section of byHeading.values()) {
    section.hashes = section.body.map((n) => hash(JSON.stringify(n)))
    section.foldable = section.body.some(hides)
  }
  return { byHeading, pieces }
}

// How many pieces differ from the ones the section had when it was closed (at least one if any do).
export function changedSince(section: Section, closed: string[]): number {
  if (section.hashes.join() === closed.join()) return 0
  return Math.max(1, section.hashes.filter((h) => !closed.includes(h)).length)
}

// Whether a comment's anchor sits on something inside the section.
export function holds(section: Section, parts: Map<TreeNode, BlockPart>) {
  const keys = new Set<string>()
  for (const node of section.body) {
    walk(node, (n) => {
      const part = parts.get(n)
      if (part) keys.add(partKey(part.anchor) as string)
      if (n.type === "codeBlock") keys.add(`code:${n.n}`)
      if (n.type === "diffBlock") keys.add(`diff:${n.n}`)
    })
  }
  return (anchor: string | undefined) => {
    if (!anchor) return false
    return keys.has(partKey(anchor) ?? anchor.split(":", 2).join(":"))
  }
}

// Whether a heading or footnote with this id is the node or inside it.
export function holdsAnchor(node: TreeNode, id: string): boolean {
  return node.id === id || !!node.children?.some((child) => holdsAnchor(child, id))
}
