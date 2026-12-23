// What was sent but the hub's page does not show yet, in the page's own shape.
import type { BatchItem, BlockView, Response, SentSend } from "@status-hub/contract"

export function asSend(
  workstream: string,
  entry: { id: string; items: BatchItem[]; at: number; until: number; failed?: boolean },
  now: number,
): SentSend {
  const at = new Date(entry.at).toISOString()
  return {
    id: entry.id,
    at,
    state: "held",
    holdUntil: new Date(entry.until).toISOString(),
    sentAt: null,
    ackedAt: null,
    noListener: false,
    // Said once the ring has run out on a post that got no answer.
    ...(entry.failed && entry.until <= now ? { unsent: true } : {}),
    items: entry.items.map(
      (item, i) =>
        ({
          ...item,
          type: "response",
          id: `${entry.id}-${i}`,
          batch: entry.id,
          workstream,
          at,
          block: "block" in item ? item.block : null,
        }) as unknown as Response,
    ),
  }
}

// The page's sends with what is on its way: the hub's own copy wins once it has one.
export function withOutgoing(
  sends: SentSend[],
  state: { outgoing: SentSend[]; gone: string[] },
): SentSend[] {
  const have = new Set(sends.map((s) => s.id))
  return [...sends, ...state.outgoing.filter((s) => !have.has(s.id))].filter(
    (s) => !state.gone.includes(s.id),
  )
}

// The blocks as they stand once the sends on their way land: what they answer no longer needs you.
export function withAnswered(blocks: BlockView[], sends: SentSend[]): BlockView[] {
  const items = sends.filter((s) => s.state === "held" && !s.unsent).flatMap((s) => s.items)
  if (items.length === 0) return blocks
  const has = (kind: string, block: string, question?: string) =>
    items.some(
      (i) => i.kind === kind && i.block === block && (!question || i.question === question),
    )
  return blocks.map((block) => {
    const type = block.interactive?.type
    if (type === "ask" && has("answer", block.id)) return { ...block, answered: true }
    if (type === "action" && has("done", block.id)) return { ...block, answered: true }
    if (type === "message" && has("message", block.id)) return { ...block, answered: true }
    if (type !== "asks" || !block.questions) return block
    const questions = block.questions.map((q) =>
      has("answer", block.id, q.id) ? { ...q, answered: true } : q,
    )
    return { ...block, questions }
  })
}
