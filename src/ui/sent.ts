// The words and lines of the Sent card, its receipt and Home's line. Pure, so the tests read them
// without rendering. Times are local, as the rest of the viewer shows them.
import { anchorLabel } from "../shared/anchor.ts"
import type { BlockView, Option, Response, SentSummary } from "../shared/types.ts"
import { idleLine } from "./nudge.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

export type SentLine = { label: string; text: string; images?: string[]; workstream?: string }

// How long the agent has had the send, in words: "for 12 min", or "no reply in 14 h" after an hour.
export function agentWords(since: string, now: number): string {
  const minutes = Math.max(1, Math.floor((now - Date.parse(since)) / MINUTE))
  if (minutes < 60) return `with the agent for ${minutes} min`
  return `no reply in ${Math.floor(minutes / 60)} h`
}

// The card's heading after an hour: the day the send was made, then the wait.
export function sentDay(since: string, now: number): string {
  if (now - Date.parse(since) < HOUR) return ""
  const sent = new Date(since)
  const today = new Date(now)
  const yesterday = new Date(now - 24 * HOUR)
  if (sent.toDateString() === today.toDateString()) return `Sent at ${clock(since)}`
  if (sent.toDateString() === yesterday.toDateString()) return "Sent yesterday"
  return `Sent ${sent.toLocaleDateString([], { month: "short", day: "numeric" })}`
}

export function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

export function items(n: number): string {
  return n === 1 ? "1 item" : `${n} items`
}

// Home's line for a workstream whose send is pending.
export function sentLine(summary: SentSummary, now: number): string {
  // A send with no items says nothing was sent: it is only a quiet workstream.
  if (summary.items === 0) return idleLine(summary.since, now)
  if (summary.phase === "hold") return `Sending ${items(summary.items)}…`
  if (summary.phase === "failed") return `Not delivered · ${items(summary.items)} kept`
  return `Sent ${items(summary.items)} · ${agentWords(summary.since, now)}`
}

// What a send contained, one line each, read against the page as it was (option labels, questions).
export function sentLines(list: Response[], blocks: BlockView[]): SentLine[] {
  return list.map((item) => {
    const line = lineOf(item, blocks)
    return item.images?.length
      ? { ...line, images: item.images, workstream: item.workstream }
      : line
  })
}

function lineOf(item: Response, blocks: BlockView[]): SentLine {
  const block = blocks.find((b) => b.id === item.block)
  if (item.kind === "answer") {
    const ask = askOf(block, item.question)
    const labels = (ask?.options ?? []).map((o: Option) => [o.id, o.label] as const)
    const chosen = (item.choice ?? []).map((id) => labels.find(([o]) => o === id)?.[1] ?? id)
    const answer = [chosen.join(", "), item.text].filter(Boolean).join(" · ")
    return { label: "Answer", text: `${ask?.question ?? "Question"} → ${answer}` }
  }
  if (item.kind === "done") {
    const label = block?.interactive?.type === "action" ? block.interactive.label : undefined
    return { label: "Done", text: label ? `Marked “${label}” done` : "Marked a step done" }
  }
  if (item.kind === "leave") {
    const step = block?.steps?.find((s) => s.id === item.step)?.text
    return { label: "Left out", text: step ?? "A plan step" }
  }
  if (item.kind === "comment") {
    return {
      label: "Comment",
      text: item.quote
        ? `On ${item.anchor ? `${anchorLabel(item.anchor)} ` : ""}“${item.quote}”: ${item.text ?? ""}`
        : (item.text ?? ""),
    }
  }
  return { label: "Reply", text: item.text ?? "" }
}

// The Ask an answer belongs to: the block's own Ask, or one question of its group.
function askOf(block: BlockView | undefined, question: string | undefined) {
  const spec = block?.interactive
  if (spec?.type === "ask") return spec
  if (spec?.type === "asks") return spec.asks.find((a) => a.id === question)
  return undefined
}

// The stamp plays once, when a send's hold ends in this page. These sets live only in this page's
// memory, so a reload (or a later visit) shows the word plain.
const held = new Set<string>()
const stamped = new Set<string>()

// Records that a send was seen held here.
export function markHeld(id: string): void {
  held.add(id)
}

// True once for a send that was held in this page and has not been stamped yet.
export function takeStamp(ids: string[]): boolean {
  const id = ids.find((i) => held.has(i) && !stamped.has(i))
  if (!id) return false
  stamped.add(id)
  return true
}

// "Your 1 item is kept" / "Your 4 items are kept": the plural agrees with the count.
export function keptLine(n: number): string {
  return n === 1 ? "Your 1 item is kept on this page." : `Your ${n} items are kept on this page.`
}

// Splits a page's blocks into runs in page order. A block that needs the user (an unanswered Ask
// or action) is never folded; every other run folds under the Sent card or a Finished card.
export function foldSegments(
  blocks: BlockView[],
  needsYou: (block: BlockView) => boolean,
): { fold: boolean; blocks: BlockView[] }[] {
  const runs: { fold: boolean; blocks: BlockView[] }[] = []
  for (const block of blocks) {
    const fold = !needsYou(block)
    const last = runs.at(-1)
    if (last && last.fold === fold) last.blocks.push(block)
    else runs.push({ fold, blocks: [block] })
  }
  return runs
}

// Event name for "show this block": the navigator dispatches it before it scrolls to a block, so a
// block under a closed fold opens the fold first. The page listens for it.
export const REVEAL = "status-hub:reveal"
