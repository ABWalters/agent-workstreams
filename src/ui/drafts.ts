// The page's drafts for one thread: the core's store, read through a signal so the page redraws.
// One registry hands every component the same instance for a thread.

import { answerKey, type BlockView } from "@threadwrangler/contract"
import {
  type AnswerDraft,
  batchItems,
  type CommentDraft,
  type Compose,
  type Counts,
  countsOf,
  createDraftStore,
  dropNoticeText,
  type StoragePort,
  type Stored,
  sendLabel,
  staged,
} from "@threadwrangler/core"
import { createSignal } from "solid-js"

export type { AnswerDraft, CommentDraft, Compose, Counts, Stored }

export type Drafts = ReturnType<typeof createDrafts>

const port = (storage: Storage | null): StoragePort => ({
  get: (key) => storage?.getItem(key) ?? null,
  set(key, value) {
    if (value === "") storage?.removeItem(key)
    else storage?.setItem(key, value)
  },
})

export function createDrafts(thread: string, storage: Storage | null = defaultStorage()) {
  const core = createDraftStore(thread, port(storage))
  const [state, setState] = createSignal(core.getSnapshot())
  core.subscribe(() => setState(() => core.getSnapshot()))

  return {
    ...core,
    state,
    answerFor: (block: string, question?: string) => state().answers[answerKey(block, question)],
    isDone: (block: string) => state().done.includes(block),
    messageFor: (block: string) => state().messages[block],
    isLeft: (block: string, step: string) => state().left.includes(`${block}/${step}`),
    commentsFor: (block: string) => state().comments.filter((c) => c.block === block),
    counts: (): Counts => countsOf(state()),
    items: () => batchItems(state()),
    // These two say how many drafts they dropped, which is announced once.
    dropOrphans(live: string[]) {
      return announce(thread, core.dropOrphans(live))
    },
    dropStale(blocks: BlockView[]) {
      return announce(thread, core.dropStale(blocks))
    },
  }
}

function announce(thread: string, dropped: number) {
  if (dropped > 0) setNotice(thread, dropped)
  return dropped
}

// The one-time notice that drafts were dropped with their removed blocks, per thread.
const [notices, setNotices] = createSignal<Record<string, number>>({})
function setNotice(thread: string, count: number) {
  setNotices({ ...notices(), [thread]: count })
}

export function dropNotice(thread: string): number {
  return notices()[thread] ?? 0
}

export function dismissDropNotice(thread: string) {
  setNotice(thread, 0)
}

function defaultStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage
}

// One instance per thread for the life of the page.
const registry = new Map<string, Drafts>()

export function draftsFor(thread: string): Drafts {
  let drafts = registry.get(thread)
  if (!drafts) {
    drafts = createDrafts(thread)
    registry.set(thread, drafts)
  }
  return drafts
}

// Test seam: forget the in-memory instances, as a reload would.
export function forgetDrafts() {
  registry.clear()
}

// How many things the one Send would post, and what the button calls it: the core's words.
export { dropNoticeText, sendLabel, staged as sendableCount }
