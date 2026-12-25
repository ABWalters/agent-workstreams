// What the shell's composer shows, from the page's state, its own drafts and the sender.
import { type ComposerModel, composerModel } from "./composer.ts"
import type { ReplyState } from "./reply.ts"
import type { SenderState } from "./sender.ts"

export type ReplyView = {
  model: ComposerModel
  disabled: boolean
  // A send that did not get through (Retry).
  failed: boolean
  // A Retry is on its way.
  retrying: boolean
  // What failed is only that no agent has read it.
  unread: boolean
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
  const stuck = page.undelivered.length > 0 && !page.listenerless
  const model = composerModel({
    open: page.open,
    counts: { ...page.counts, reply: written },
    finished: page.finished,
    failed: stuck || sender.unsent,
    sent: !sender.unsent && ((page.sent ?? false) || sender.outgoing.length > 0),
    next: page.next,
    clear: page.clear,
  })
  const uploading = reply.uploads.length > 0 || page.uploading
  return {
    model,
    disabled:
      model.primary.disabled || sender.sending || (model.primary.action === "send" && uploading),
    failed: sender.unsent || stuck,
    retrying: sender.retrying,
    unread: !sender.unsent && (page.unread ?? false),
    error: sender.error ?? reply.problem,
    comments: page.counts.comments,
  }
}
