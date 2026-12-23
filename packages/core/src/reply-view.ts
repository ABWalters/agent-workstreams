// What the shell's composer shows, from the page's state, its own drafts and the sender.
import { type ComposerModel, composerModel } from "./composer.ts"
import type { ReplyState } from "./reply.ts"
import type { SenderState } from "./sender.ts"

export type ReplyView = {
  model: ComposerModel
  disabled: boolean
  // A send in its hold (Undo), or one that did not get through (Retry).
  sent: { phase: "hold"; id: string } | { phase: "failed" } | null
  error: string | null
  comments: number
}

export function replyView(
  reply: ReplyState,
  sender: SenderState,
  // Whether the reply box or its pictures hold anything.
  written: boolean,
): ReplyView | null {
  const page = reply.page
  if (!page) return null
  const model = composerModel({
    open: page.open,
    counts: { ...page.counts, reply: written },
    finished: page.finished,
    failed: page.undelivered.length > 0,
    sent: page.sent ?? false,
    next: page.next,
    clear: page.clear,
  })
  const uploading = reply.uploads.length > 0 || page.uploading
  return {
    model,
    disabled:
      model.primary.disabled || sender.sending || (model.primary.action === "send" && uploading),
    sent: page.held
      ? { phase: "hold", id: page.held }
      : sender.unsent || page.undelivered.length > 0
        ? { phase: "failed" }
        : null,
    error: sender.error ?? reply.problem,
    comments: page.counts.comments,
  }
}
