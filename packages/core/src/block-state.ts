// What a block says of itself: the record of its answers and how many it still waits for.
import type { BlockView } from "@status-hub/contract"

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
