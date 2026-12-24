// What a block can do with the viewer's state. The page backs it with drafts (nothing is sent until
// the composer's Send); a read-only view shows the record. `question` names one Ask of an Asks
// group; a single Ask leaves it out.
import { type BlockView, fingerprintOf } from "@status-hub/contract"
import { type MessageDraft, settledAnswer } from "@status-hub/core"
import { uploadsBlocked } from "./attachments.ts"
import { type Drafts, sendableCount, sendLabel } from "./drafts.ts"

// Block state as the page shows it: the server's record first, then the drafts.
export function pageActions(drafts: Drafts): Actions {
  return {
    page: true,
    answer(block, question) {
      const settled = settledAnswer(block, question)
      if (settled) {
        const { chosen, text = "", skipped = false } = settled
        return { choice: chosen, text, skipped, locked: true, draft: false }
      }
      const d = drafts.answerFor(block.id, question)
      return {
        choice: d?.choice ?? [],
        text: d?.text ?? "",
        skipped: d?.skipped ?? false,
        locked: false,
        draft: d !== undefined,
      }
    },
    // Each draft records the Ask version on the page now, so the hub can tell a stale answer.
    message: {
      get: (block) => drafts.messageFor(block.id),
      set: (block, draft) => drafts.setMessage(block.id, draft, fingerprintOf(block)),
    },
    pick: (block, option, multi, question) =>
      drafts.pick(block.id, option, multi, question, fingerprintOf(block, question)),
    other: (block, question) =>
      drafts.chooseOther(block.id, question, fingerprintOf(block, question)),
    setText: (block, text, question) =>
      drafts.setAnswerText(block.id, text, question, fingerprintOf(block, question)),
    skip: (block, question) =>
      drafts.toggleSkip(block.id, question, fingerprintOf(block, question)),
    done(block) {
      const draft = !block.answered && drafts.isDone(block.id)
      return { on: block.answered || draft, locked: block.answered, draft }
    },
    images: {
      scope: drafts.workstream,
      get: (block, question) => drafts.answerFor(block.id, question)?.images ?? [],
      set: (block, names, question) =>
        drafts.setAnswerImages(block.id, names, question, fingerprintOf(block, question)),
    },
    toggleDone: (block) => drafts.setDone(block.id, !drafts.isDone(block.id), fingerprintOf(block)),
    leftOut: (block, step) => drafts.isLeft(block.id, step),
    toggleLeave: (block, step) => drafts.toggleLeave(block.id, step),
  }
}

export type AnswerView = {
  choice: string[]
  text: string
  skipped?: boolean
  locked: boolean
  draft: boolean
}
export type DoneView = { on: boolean; locked: boolean; draft: boolean }

export type Actions = {
  // Set on a page, which sends every draft with its one Send; unset where the view only reads.
  page?: boolean
  answer(block: BlockView, question?: string): AnswerView
  pick(block: BlockView, option: string, multi: boolean, question?: string): void
  // Selects the typed answer: clears any chosen option.
  other(block: BlockView, question?: string): void
  setText(block: BlockView, text: string, question?: string): void
  // Skips a question as a draft, or takes it back. Absent where the view only reads.
  skip?(block: BlockView, question?: string): void
  // Pictures on the typed answer, uploaded to `scope` (a workstream). Absent where the view only reads,
  // which keeps the plain one-line box.
  images?: {
    scope: string
    get(block: BlockView, question?: string): string[]
    set(block: BlockView, names: string[], question?: string): void
  }
  // The draft on a <Message>. Absent where the view only reads.
  message?: {
    get(block: BlockView): MessageDraft | undefined
    set(block: BlockView, draft: MessageDraft | null): void
  }
  done(block: BlockView): DoneView
  toggleDone(block: BlockView): void
  // Plan steps: whether a step is left out as a draft, and leaving it out or back in. Absent where the view
  // only reads.
  leftOut?(block: BlockView, step: string): boolean
  toggleLeave?(block: BlockView, step: string): void
}
