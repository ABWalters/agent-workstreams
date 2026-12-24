// Where a block's threads and pending comments show: under their piece, or under the block (the key
// null), which also takes the ones whose piece is gone or may no longer be the same after a change.
import { type BlockView, partKey, type Thread } from "@status-hub/contract"
import type { CommentDraft } from "./draft-shapes.ts"
import type { BlockPart } from "./parts.ts"

export function blockNotes(
  block: Pick<BlockView, "changed" | "threads">,
  // The pending comments on this block.
  pending: CommentDraft[],
  parts: Iterable<BlockPart>,
) {
  const keys = new Set([...parts].map((p) => partKey(p.anchor)))
  const stale = (at: string) => block.changed !== null && at < block.changed
  const place = (anchor: string | undefined, old = false) => {
    const key = partKey(anchor)
    return !old && key && keys.has(key) ? key : null
  }
  const known = new Set(block.threads.map((t) => t.id))
  const threadsAt = (key: string | null) =>
    block.threads.filter((t) => place(t.anchor, t.status === "outdated") === key)
  // Pending comments that start a thread of their own.
  const freshAt = (key: string | null) =>
    pending.filter(
      (c) => (!c.thread || !known.has(c.thread)) && place(c.anchor, stale(c.at)) === key,
    )
  // Where the box or the open discussion shows: a reply with its thread and a rewrite with its
  // comment, which may be under the block although their piece is still there.
  const placeOf = (at: { anchor?: string; thread?: string; editing?: string }) => {
    const thread = block.threads.find((t) => t.id === at.thread)
    if (thread) return place(thread.anchor, thread.status === "outdated")
    const comment = pending.find((c) => c.id === at.editing)
    return comment ? place(comment.anchor, stale(comment.at)) : place(at.anchor)
  }
  return {
    placeOf,
    stale,
    place,
    threadsAt,
    freshAt,
    repliesTo: (thread: Thread) => pending.filter((c) => c.thread === thread.id),
    discussed: (anchor: string | undefined) => {
      const key = place(anchor)
      return pending.some((c) => place(c.anchor, stale(c.at)) === key) || threadsAt(key).length > 0
    },
  }
}

// The anchors that already have a comment, for the mark on a code or diff line: a draft, the box
// being written, or a thread still open.
export function commentedAnchors(
  block: Pick<BlockView, "id" | "threads">,
  pending: CommentDraft[],
  compose: { block: string; anchor?: string } | null,
): Set<string> {
  return new Set([
    ...pending.flatMap((c) => (c.anchor ? [c.anchor] : [])),
    ...block.threads.flatMap((t) => (t.anchor && t.status !== "resolved" ? [t.anchor] : [])),
    ...(compose?.block === block.id && compose.anchor ? [compose.anchor] : []),
  ])
}
