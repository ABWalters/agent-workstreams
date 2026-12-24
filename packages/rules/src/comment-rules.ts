// The rules of a comment and its replies: which block it is on, what an agent's answer and a user's resolve
// look like, and what an archive keeps. Each mode stores the events and shows the result.
import type {
  ArchivedComment,
  BlockRef,
  CommentAnswer,
  HubEvent,
  Resolution,
} from "@status-hub/contract"
import { commentsOf, liveEvents } from "@status-hub/pages/view"
import { HubError, notFound } from "./errors.ts"

export const COMMENT_REPLY_CHARS = 2000

type Stamp = { id: string; at: string }
type CommentOn = { workstream: string; blocks: BlockRef[]; events: HubEvent[]; comment: string }

// The block a comment is on.
export function commentBlock({ workstream, blocks, events, comment }: CommentOn): string {
  const live = liveEvents(blocks, events)
  const ref = blocks.find((b) => commentsOf(b, live).some((t) => t.id === comment))
  if (!ref) throw notFound(`comment "${comment}" in ${workstream}`)
  return ref.id
}

export function commentAnswer(on: CommentOn, text: string, stamp: Stamp): CommentAnswer {
  const words = text.trim()
  if (!words) throw new HubError("a reply needs text")
  if ([...words].length > COMMENT_REPLY_CHARS) {
    throw new HubError(`a reply is at most ${COMMENT_REPLY_CHARS} characters. Keep it short.`)
  }
  const block = commentBlock(on)
  return { type: "comment-reply", ...stamp, block, comment: on.comment, text: words }
}

export function commentResolution(on: CommentOn, resolved: boolean, stamp: Stamp): Resolution {
  const block = commentBlock(on)
  const reopen = resolved ? {} : { reopen: true }
  return { type: "resolve", ...stamp, block, comment: on.comment, ...reopen, by: "user" }
}

// A block's whole conversations, as an archive keeps them.
export function archivedComments(block: BlockRef, events: HubEvent[]): ArchivedComment[] {
  return commentsOf(block, events).map(({ status: _status, ...comment }) => comment)
}
