// The word diff of two rendered blocks: a copy of the new tree with "ins" and "del" nodes in it, so
// changes show inside paragraphs, lists and table cells. Returns null when the change cannot be shown
// in place (a component, a diagram or a code block differs), and `heavy` when more than half of the
// words changed; both are shown as before and after instead.
import type { TreeNode } from "@threadwrangler/contract"

export type TreeDiff = { tree: TreeNode; heavy: boolean }

// Nodes whose children are blocks of their own; every other parent holds running text.
const CONTAINERS = new Set([
  "root",
  "list",
  "listItem",
  "table",
  "tableRow",
  "blockquote",
  "requirements",
  "reqRule",
  "reqScenario",
  "timeline",
  "tlRow",
  "tlCell",
])
// Above this many comparisons a pair of runs is shown as replaced, not compared word by word.
const MAX_CELLS = 4_000_000
// Pairing rows or items costs far more for each pair, so a long table is shown before and after.
const MAX_BLOCK_PAIRS = 40_000

class Opaque extends Error {}

type Token = { key: string; node: TreeNode; wrappers: TreeNode[] }
type Kind = "same" | "add" | "del"
type Op<T> = { kind: Kind; value: T }
type Count = Record<Kind, number>

export function treeDiff(before: TreeNode, after: TreeNode): TreeDiff | null {
  try {
    const count: Count = { same: 0, add: 0, del: 0 }
    const tree = diffNode(before, after, count)
    return { tree, heavy: Math.max(count.add, count.del) > count.same }
  } catch (error) {
    if (error instanceof Opaque) return null
    throw error
  }
}

function diffNode(a: TreeNode, b: TreeNode, count: Count): TreeNode {
  if (JSON.stringify(a) === JSON.stringify(b)) {
    count.same += words(b).length
    return b
  }
  if (a.type !== b.type || !b.children || opaque(b)) throw new Opaque()
  // A step's keyword is not among its words: a changed one is kept, to be shown struck out.
  const was = a.kw !== b.kw ? { was: a.kw } : {}
  if (a.kw !== b.kw) {
    count.add++
    count.del++
  }
  const children = CONTAINERS.has(b.type)
    ? diffBlocks(a.children ?? [], b.children, b.type === "tableRow", count)
    : diffText(a.children ?? [], b.children, count)
  return { ...b, ...was, children }
}

// Leaves that are words or sit among them; any other leaf (a code block, a rule) and any component
// is compared only as a whole.
const ATOMS = new Set(["text", "inlineCode", "break", "image", "footnoteReference"])
const opaque = (node: TreeNode) =>
  node.type.startsWith("mdx") || (!node.children && !ATOMS.has(node.type))

// Aligns two runs of blocks by likeness, then compares each pair. Cells pair by position.
function diffBlocks(a: TreeNode[], b: TreeNode[], cells: boolean, count: Count): TreeNode[] {
  if (cells && a.length === b.length) return b.map((n, i) => diffNode(a[i]!, n, count))
  if (a.length * b.length > MAX_BLOCK_PAIRS) throw new Opaque()
  return align(a, b, likeness).map((op) => {
    if (op.kind === "same") return diffNode(op.value[0]!, op.value[1]!, count)
    const node = op.value[0]!
    count[op.kind] += words(node).length
    return mark(node, op.kind === "add" ? "ins" : "del")
  })
}

// Nodes their parent has only one of: a reworded one is compared in place, never doubled.
const SLOTS = new Set([
  "reqRuleTitle",
  "reqNote",
  "reqScenarioTitle",
  "tlTime",
  "tlCell",
  "tlWhat",
  "tlResult",
  "tlAll",
])

// The same kind of node with at least a third of its words in common; higher is more alike.
function likeness(a: TreeNode, b: TreeNode): number {
  // An event moved to the other column of a timeline is a removal and an addition.
  if (a.type !== b.type || a.track !== b.track) return 0
  if (JSON.stringify(a) === JSON.stringify(b)) return 2
  const left = new Set(words(a))
  const right = words(b)
  const shared = right.filter((w) => left.has(w)).length
  const score = (2 * shared) / (words(a).length + right.length || 1)
  return score >= 0.34 ? score : SLOTS.has(a.type) ? 0.34 : 0
}

// The order-keeping pairing of two lists with the most likeness in total.
function align<T>(a: T[], b: T[], like: (a: T, b: T) => number): Op<T[]>[] {
  const scores = a.map((x) => b.map((y) => like(x, y)))
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const paired = scores[i]![j]! > 0 ? best[i + 1]![j + 1]! + scores[i]![j]! : 0
      best[i]![j] = Math.max(paired, best[i + 1]![j]!, best[i]![j + 1]!)
    }
  }
  const ops: Op<T[]>[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    const score = scores[i]?.[j] ?? 0
    if (score > 0 && best[i]![j] === best[i + 1]![j + 1]! + score) {
      ops.push({ kind: "same", value: [a[i++]!, b[j++]!] })
    } else if (i < a.length && (j >= b.length || best[i]![j] === best[i + 1]![j]!)) {
      ops.push({ kind: "del", value: [a[i++]!] })
    } else {
      ops.push({ kind: "add", value: [b[j++]!] })
    }
  }
  return ops
}

// Wraps every piece of text under a node, so lists and tables keep their shape.
function mark(node: TreeNode, type: "ins" | "del"): TreeNode {
  if (opaque(node)) throw new Opaque()
  if (!node.children) return { type, children: [node] }
  return { ...node, children: node.children.map((c) => mark(c, type)) }
}

function diffText(a: TreeNode[], b: TreeNode[], count: Count): TreeNode[] {
  const before = tokens(a, [])
  const after = tokens(b, [])
  const ops: Op<Token>[] =
    before.length * after.length > MAX_CELLS
      ? [
          ...before.map((value): Op<Token> => ({ kind: "del", value })),
          ...after.map((value): Op<Token> => ({ kind: "add", value })),
        ]
      : align(before, after, (x, y) => (x.key === y.key ? 1 : 0)).map((op) => ({
          kind: op.kind,
          value: op.value.at(-1)!,
        }))
  for (const op of ops) if (!isSpace(op.value)) count[op.kind]++
  return rebuild(joinSpaces(ops), 0)
}

const isSpace = (t: Token) => t.node.type === "text" && String(t.node.value).trim() === ""

// A space between two changes joins them, so a replaced phrase reads as one removal and one addition.
function joinSpaces(ops: Op<Token>[]): Op<Token>[] {
  const out: Op<Token>[] = []
  let dels: Op<Token>[] = []
  let adds: Op<Token>[] = []
  const flush = () => {
    out.push(...dels, ...adds)
    dels = []
    adds = []
  }
  ops.forEach((op, i) => {
    const next = ops[i + 1]
    const between = dels.length + adds.length > 0 && next !== undefined && next.kind !== "same"
    if (op.kind === "same" && isSpace(op.value) && between) {
      dels.push({ kind: "del", value: op.value })
      adds.push({ kind: "add", value: op.value })
    } else if (op.kind === "del") dels.push(op)
    else if (op.kind === "add") adds.push(op)
    else {
      flush()
      out.push(op)
    }
  })
  flush()
  return out
}

function tokens(nodes: TreeNode[], wrappers: TreeNode[]): Token[] {
  return nodes.flatMap((node): Token[] => {
    if (opaque(node)) throw new Opaque()
    if (node.children) return tokens(node.children, [...wrappers, node])
    const shape = wrappers.map((w) => `${w.type}:${String(w.url ?? "")}`).join("/")
    if (node.type !== "text") return [{ key: `${shape} ${JSON.stringify(node)}`, node, wrappers }]
    return String(node.value ?? "")
      .split(/(\s+)/)
      .filter((t) => t !== "")
      .map((t) => ({ key: `${shape} ${t}`, node: { type: "text", value: t }, wrappers }))
  })
}

// Puts tokens back inside their links and emphasis, and each run of changes inside ins or del.
function rebuild(ops: Op<Token>[], depth: number): TreeNode[] {
  const out: TreeNode[] = []
  for (let i = 0; i < ops.length; ) {
    const { kind, value } = ops[i]!
    const wrapper = value.wrappers[depth]
    let j = i + 1
    if (wrapper) {
      while (j < ops.length && ops[j]!.value.wrappers[depth] === wrapper) j++
      out.push({ ...wrapper, children: rebuild(ops.slice(i, j), depth + 1) })
    } else {
      while (j < ops.length && ops[j]!.kind === kind && !ops[j]!.value.wrappers[depth]) j++
      const run = ops.slice(i, j).map((op) => op.value.node)
      const text = run.every((n) => n.type === "text")
      const nodes = text ? [{ type: "text", value: run.map((n) => n.value).join("") }] : run
      if (kind === "same") out.push(...nodes)
      else out.push({ type: kind === "add" ? "ins" : "del", children: nodes })
    }
    i = j
  }
  return out
}

function words(node: TreeNode): string[] {
  if (typeof node.value === "string") return node.value.split(/\s+/).filter(Boolean)
  return (node.children ?? []).flatMap(words)
}
