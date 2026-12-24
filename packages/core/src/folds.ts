// Which headings are closed on a workstream, remembered on the device: section id to the hashes its
// pieces had when it was closed. And what a section says about itself while closed.
import type { BlockView, TreeNode } from "@status-hub/contract"
import type { Mark } from "./changes.ts"
import type { CommentDraft } from "./draft-shapes.ts"
import type { BlockPart } from "./parts.ts"
import type { StoragePort } from "./ports.ts"
import { changedSince, holds, type Section, sectionsOf } from "./sections.ts"
import { createStore } from "./store.ts"

export type Closed = Record<string, string[]>

export type SectionState = {
  closed: boolean
  comments: number
  pending: number
  updated: number
}

export const foldId = (block: string, section: Section) => `${block}/${section.key}`

export function createFolds(storage: StoragePort, workstream: string) {
  const key = `status-hub:folds:${workstream}`
  let start: Closed = {}
  try {
    start = JSON.parse(storage.get(key) ?? "{}") as Closed
  } catch {}
  const store = createStore<Closed>(start)
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    get: (id: string): string[] | undefined => store.getSnapshot()[id],
    set(entries: { id: string; hashes: string[] }[], close: boolean) {
      const next = { ...store.getSnapshot() }
      for (const e of entries) {
        if (close) next[e.id] = e.hashes
        else delete next[e.id]
      }
      store.set(next)
      try {
        storage.set(key, JSON.stringify(next))
      } catch {
        // Storage full or disabled: the sections open again on the next load.
      }
    },
  }
}

export type FoldStore = ReturnType<typeof createFolds>

export function sectionState(
  section: Section,
  from: {
    // The hashes it was closed with, or nothing when it is open.
    stored: string[] | undefined
    block: Pick<BlockView, "comments">
    pending: CommentDraft[]
    parts: Map<TreeNode, BlockPart>
    // Where a comment is being written: its section stays open.
    writing?: string | undefined
  },
): SectionState {
  const stored = section.foldable ? from.stored : undefined
  const inside = holds(section, from.parts)
  return {
    closed: !!stored && !inside(from.writing),
    comments: from.block.comments.filter((t) => inside(t.anchor)).length,
    pending: from.pending.filter((c) => inside(c.anchor)).length,
    updated: stored ? changedSince(section, stored) : 0,
  }
}

// Whether a section, once closed, would hide text that is unread: all of a new block, and each
// section that differs from what was last read.
export function unreadSections(mark: Mark | undefined) {
  const old = mark?.before
  const was = new Map(
    (old ? [...sectionsOf(old.tree, old).byHeading.values()] : []).map((s) => [s.key, s.hashes]),
  )
  return (section: Section) => {
    const before = was.get(section.key)
    return !!mark && !mark.read && (!before || changedSince(section, before) > 0)
  }
}
