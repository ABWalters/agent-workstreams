// The page's drafts for one workstream: the core's store, read through a signal so the page redraws.
// One registry hands every component the same instance for a workstream.

import { answerKey, type BlockView } from "@status-hub/contract"
import {
  type AnswerDraft,
  batchItems,
  type CommentDraft,
  type Compose,
  type Counts,
  countsOf,
  createDraftStore,
  type StoragePort,
  type Stored,
  sendLabel,
  staged,
} from "@status-hub/core"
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

export function createDrafts(workstream: string, storage: Storage | null = defaultStorage()) {
  const core = createDraftStore(workstream, port(storage))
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
      return announce(workstream, core.dropOrphans(live))
    },
    dropStale(blocks: BlockView[]) {
      return announce(workstream, core.dropStale(blocks))
    },
  }
}

function announce(workstream: string, dropped: number) {
  if (dropped > 0) setNotice(workstream, dropped)
  return dropped
}

// The one-time notice that drafts were dropped with their removed blocks, per workstream.
const [notices, setNotices] = createSignal<Record<string, number>>({})
function setNotice(workstream: string, count: number) {
  setNotices({ ...notices(), [workstream]: count })
}

export function dropNotice(workstream: string): number {
  return notices()[workstream] ?? 0
}

export function dismissDropNotice(workstream: string) {
  setNotice(workstream, 0)
}

export function dropNoticeText(count: number): string {
  return count === 1
    ? "1 draft was removed: its block or question changed or was removed."
    : `${count} drafts were removed: their blocks or questions changed or were removed.`
}

function defaultStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage
}

// One instance per workstream for the life of the page.
const registry = new Map<string, Drafts>()

export function draftsFor(workstream: string): Drafts {
  let drafts = registry.get(workstream)
  if (!drafts) {
    drafts = createDrafts(workstream)
    registry.set(workstream, drafts)
  }
  return drafts
}

// Test seam: forget the in-memory instances, as a reload would.
export function forgetDrafts() {
  registry.clear()
}

// How many things the one Send would post, and what the button calls it: the core's words.
export { sendLabel, staged as sendableCount }
