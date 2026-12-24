// What a block says of itself: the record of its answers and how many it still waits for.
import type { BlockView } from "@threadwrangler/contract"
import type { AnswerDraft } from "./draft-shapes.ts"

// The server's record of an answer: a single Ask, or one question of an Asks group.
export function settledAnswer(
  block: BlockView,
  question?: string,
): { chosen: string[]; text?: string; skipped?: boolean } | null {
  if (question === undefined) {
    return block.answered
      ? { chosen: block.chosen, text: block.text, skipped: block.skipped }
      : null
  }
  const state = block.questions?.find((q) => q.id === question)
  return state?.answered ? { chosen: state.chosen, text: state.text, skipped: state.skipped } : null
}

// Blocks still waiting on you: one per Ask or ActionRequired, one per unanswered question of a group.
export function pendingCount(block: BlockView): number {
  if (!block.interactive) return 0
  if (block.interactive.type === "asks")
    return block.questions?.filter((q) => !q.answered).length ?? 0
  return block.answered ? 0 : 1
}

export type AnswerView = {
  choice: string[]
  text: string
  skipped?: boolean
  locked: boolean
  draft: boolean
}

// An Ask as a page shows it: the server's record first, then what is drafted.
export function answerView(
  block: BlockView,
  draft: AnswerDraft | undefined,
  question?: string,
): AnswerView {
  const settled = settledAnswer(block, question)
  if (settled) {
    const { chosen, text = "", skipped = false } = settled
    return { choice: chosen, text, skipped, locked: true, draft: false }
  }
  return {
    choice: draft?.choice ?? [],
    text: draft?.text ?? "",
    skipped: draft?.skipped ?? false,
    locked: false,
    draft: draft !== undefined,
  }
}

// The title of a block's running work.
export const workTitle = (block: BlockView): string =>
  block.tree.children
    ?.find((c) => c.name === "WorkInProgress")
    ?.attributes?.find((a) => a.name === "title")?.value ?? ""
