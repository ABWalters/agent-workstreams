// Settled choices leave the page. A Decision that is acted on (actedOn=) or superseded
// (supersededBy=) is cut out of its block: the live MDX keeps what still needs the user or the
// reader, and each cut-out Decision is returned as its own MDX to archive. A Decision still waiting
// for the agent (no actedOn, no supersededBy) stays. Pure: the hub stores both halves.
import { parseMdxOrThrow } from "./mdx.ts"

type Node = {
  type: string
  name?: string | null
  attributes?: { name: string; value?: string | null }[]
  children?: Node[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

export type Settled = { live: string; settled: string[] }

type Range = { start: number; end: number }

export function settledDecisions(block: string, source: string): Settled {
  const root = parseMdxOrThrow(block, source) as unknown as { children: Node[] }
  const cuts: Range[] = []
  const settled: string[] = []
  const cut = (node: Node) => {
    const range = rangeOf(node)
    cuts.push(range)
    settled.push(source.slice(range.start, range.end))
  }
  for (const top of root.children) {
    if (isDecision(top)) {
      if (isSettled(top)) cut(top)
      continue
    }
    if (top.type === "mdxJsxFlowElement" && top.name === "Decisions") {
      const decisions = decisionsIn(top)
      const gone = decisions.filter(isSettled)
      if (gone.length === 0) continue
      if (gone.length === decisions.length) cuts.push(rangeOf(top))
      for (const g of gone) {
        settled.push(source.slice(rangeOf(g).start, rangeOf(g).end))
        if (gone.length !== decisions.length) cuts.push(rangeOf(g))
      }
      continue
    }
    // A one-line Decision parses inside a paragraph.
    if (top.type === "paragraph") {
      const decisions = decisionsIn(top)
      if (decisions.length > 0 && decisions.every(isSettled)) {
        cuts.push(rangeOf(top))
        for (const d of decisions) settled.push(source.slice(rangeOf(d).start, rangeOf(d).end))
      }
    }
  }
  if (cuts.length === 0) return { live: source, settled: [] }
  let live = source
  for (const { start, end } of [...cuts].sort((a, b) => b.start - a.start)) {
    live = live.slice(0, start) + live.slice(end)
  }
  return { live: live.replace(/\n{3,}/g, "\n\n").trim(), settled }
}

// The Decision elements of a Decisions list or a paragraph, looking one level in.
function decisionsIn(node: Node): Node[] {
  return (node.children ?? []).flatMap((c) =>
    isDecision(c) ? [c] : c.type === "paragraph" ? (c.children ?? []).filter(isDecision) : [],
  )
}

function isDecision(node: Node): boolean {
  return (
    (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
    node.name === "Decision"
  )
}

function isSettled(node: Node): boolean {
  return (node.attributes ?? []).some(
    (a) => (a.name === "actedOn" || a.name === "supersededBy") && typeof a.value === "string",
  )
}

function rangeOf(node: Node): Range {
  return { start: node.position?.start.offset ?? 0, end: node.position?.end.offset ?? 0 }
}
