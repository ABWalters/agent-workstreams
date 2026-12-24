// Turns an answered question into a one-line Decision, once the agent has read the answer. Only a
// clear answer settles: a listed option (or a ticked action) with no typed text or picture, no
// reply in the same send and no unresolved comment on the block. A group settles only when every
// question in it is clear. A skip is clear: it reads "Skipped". Anything else stays for the agent. Pure: the hub stores the result.

import type { Interactive, Response } from "@threadwrangler/contract"
import { LIMITS } from "@threadwrangler/pages/limits"
import { parseMdx } from "@threadwrangler/pages/parse"

type Node = {
  type: string
  name?: string | null
  children?: Node[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

export type Shown = { question: string; labels: string[] }
export type Settlement = {
  source: string
  // What each settling response answered, by response id: the Ask leaves the page.
  shown: Map<string, Shown>
}

export type SettleInput = {
  source: string
  interactive: Interactive | null
  // The answers and done ticks that match the block as it is now, oldest first.
  answers: Response[]
  // Every response of the thread, to find replies sent with an answer.
  responses: Response[]
  openComments: boolean
}

export function settleBlock(input: SettleInput): Settlement | null {
  const { source, interactive, answers, responses, openComments } = input
  // A message stays a message: the page draws what was decided on it.
  if (!interactive || interactive.type === "message" || openComments) return null
  const replied = new Set(responses.filter((r) => r.kind === "reply").map((r) => r.batch))
  const shown = new Map<string, Shown>()

  const decide = (question: string, answer: Response | undefined, labels: string[] | null) => {
    if (!answer || labels === null || replied.has(answer.batch)) return null
    shown.set(answer.id, { question, labels })
    const attrs = `question="${attribute(clip(question, LIMITS.decisionQuestion))}" by="you" at="${answer.at}"`
    const text = answer.kind === "done" ? "Done" : clip(labels.join(", "), LIMITS.decisionAnswer)
    return `<Decision ${attrs}>${escaped(text)}</Decision>`
  }

  let decision: string | null
  if (interactive.type === "action") {
    const done = answers.filter((a) => a.kind === "done").at(-1)
    decision = decide(interactive.label, done, [])
  } else {
    const grouped = interactive.type === "asks"
    const lines = (grouped ? interactive.asks : [{ ...interactive, id: undefined }]).map((ask) => {
      const last = answers.filter((a) => a.question === ask.id).at(-1)
      return decide(ask.question, last, clearLabels(last, ask.options, ask.multi))
    })
    if (lines.includes(null)) return null
    decision = grouped ? `<Decisions>\n${lines.join("\n")}\n</Decisions>` : (lines[0] ?? null)
  }
  if (decision === null) return null
  const node = questionNode(parseMdx(source) as unknown as Node)
  const start = node?.position?.start.offset
  const end = node?.position?.end.offset
  if (start === undefined || end === undefined) return null
  return { source: source.slice(0, start) + decision + source.slice(end), shown }
}

// The chosen options' labels, or null when the answer needs the agent to read it.
function clearLabels(
  answer: Response | undefined,
  options: { id: string; label: string }[],
  multi: boolean,
): string[] | null {
  const choice = answer?.choice ?? []
  if (answer?.skipped) return ["Skipped"]
  if (!answer || answer.text?.trim() || answer.images?.length) return null
  if (choice.length === 0 || (!multi && choice.length > 1)) return null
  const labels = choice.map((id) => options.find((o) => o.id === id)?.label)
  return labels.every((l) => l !== undefined) ? (labels as string[]) : null
}

function questionNode(node: Node): Node | undefined {
  if (["Ask", "Asks", "ActionRequired"].includes(node.name ?? "")) return node
  for (const child of node.children ?? []) {
    const found = questionNode(child)
    if (found) return found
  }
  return undefined
}

function clip(text: string, max: number): string {
  const chars = [...text.replace(/\s+/g, " ").trim()]
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("")
}

const attribute = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;")

// Plain text as inline MDX: nothing in a label may read as a tag, an expression or a link.
const escaped = (text: string) => text.replace(/[\\`*_{}[\]<>&~|!]/g, "\\$&")
