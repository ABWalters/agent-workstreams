// The rules of a comment thread: which block it is on, what an agent's answer and a user's resolve
// look like, and what an archive keeps. Each mode stores the events and shows the result.
import type {
  ArchivedComment,
  BlockRef,
  HubEvent,
  Resolution,
  ThreadAnswer,
} from "@status-hub/contract"
import { liveEvents, threadsOf } from "@status-hub/pages/view"
import { HubError, notFound } from "./errors.ts"

export const THREAD_REPLY_CHARS = 2000

type Stamp = { id: string; at: string }
type ThreadOn = { workstream: string; blocks: BlockRef[]; events: HubEvent[]; thread: string }

// The block a thread is on.
export function threadBlock({ workstream, blocks, events, thread }: ThreadOn): string {
  const live = liveEvents(blocks, events)
  const ref = blocks.find((b) => threadsOf(b, live).some((t) => t.id === thread))
  if (!ref) throw notFound(`comment thread "${thread}" in ${workstream}`)
  return ref.id
}

export function threadAnswer(on: ThreadOn, text: string, stamp: Stamp): ThreadAnswer {
  const words = text.trim()
  if (!words) throw new HubError("a reply needs text")
  if ([...words].length > THREAD_REPLY_CHARS) {
    throw new HubError(`a reply is at most ${THREAD_REPLY_CHARS} characters. Keep it short.`)
  }
  const block = threadBlock(on)
  return { type: "thread-reply", ...stamp, block, thread: on.thread, text: words }
}

export function threadResolution(on: ThreadOn, resolved: boolean, stamp: Stamp): Resolution {
  const block = threadBlock(on)
  const reopen = resolved ? {} : { reopen: true }
  return { type: "resolve", ...stamp, block, thread: on.thread, ...reopen, by: "user" }
}

// A block's whole conversations, as an archive keeps them.
export function archivedThreads(block: BlockRef, events: HubEvent[]): ArchivedComment[] {
  return threadsOf(block, events).map(({ status: _status, ...thread }) => thread)
}
