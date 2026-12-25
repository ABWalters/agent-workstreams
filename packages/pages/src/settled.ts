// Decisions leave the page. One that is acted on (actedOn=) or superseded (supersededBy=) never
// stays; any other stays until the agent's next page write (the hub passes those in `gone`). Each is
// cut out of its block and returned as its own MDX to archive. Pure: the hub stores both halves.
import { parseMdxOrThrow } from "./mdx.ts"

type Node = {
  type: string
  name?: string | null
  value?: string
  url?: string
  attributes?: { name: string; value?: string | null }[]
  children?: Node[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

// `key` is what makes two writes the same decision: its question and its answer.
export type CutDecision = { key: string; done: boolean; mdx: string }

export type Cut = { live: string; cut: CutDecision[] }

export function cutDecisions(
  block: string,
  source: string,
  gone: (decision: CutDecision) => boolean,
): Cut {
  const root = parseMdxOrThrow(block, source) as unknown as { children: Node[] }
  const ranges: { start: number; end: number }[] = []
  const cut: CutDecision[] = []
  const rangeOf = (node: Node) => ({
    start: node.position?.start.offset ?? 0,
    end: node.position?.end.offset ?? 0,
  })
  // True when the whole node goes: a Decision, or a list or paragraph left with nothing else.
  const visit = (node: Node): boolean => {
    if (isDecision(node)) {
      const { start, end } = rangeOf(node)
      const found = { key: keyOf(node), done: isDone(node), mdx: source.slice(start, end) }
      if (!gone(found)) return false
      cut.push(found)
      return true
    }
    const kids = node.children ?? []
    const emptied = kids.map(visit)
    const holder = node.name === "Decisions" || node.type === "paragraph"
    const blank = (kid: Node) => kid.type === "text" && !kid.value?.trim()
    if (holder && emptied.includes(true) && kids.every((k, i) => emptied[i] || blank(k))) {
      return true
    }
    for (const [i, kid] of kids.entries()) if (emptied[i]) ranges.push(rangeOf(kid))
    return false
  }
  for (const top of root.children) if (visit(top)) ranges.push(rangeOf(top))
  if (ranges.length === 0) return { live: source, cut }
  let live = source
  for (const { start, end } of ranges.sort((a, b) => b.start - a.start)) {
    live = live.slice(0, start) + live.slice(end)
  }
  return { live: live.replace(/\n{3,}/g, "\n\n").trim(), cut }
}

function isDecision(node: Node): boolean {
  return (
    (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
    node.name === "Decision"
  )
}

function isDone(node: Node): boolean {
  return (node.attributes ?? []).some(
    (a) => (a.name === "actedOn" || a.name === "supersededBy") && typeof a.value === "string",
  )
}

function keyOf(node: Node): string {
  const question = node.attributes?.find((a) => a.name === "question")?.value ?? ""
  // A link's or picture's target is part of the answer: same label, other address, is a new one.
  const text = (n: Node): string =>
    [n.value ?? (n.children ?? []).map(text).join(" "), n.url ?? ""].join(" ")
  return JSON.stringify([question, text(node).replace(/\s+/g, " ").trim()])
}
