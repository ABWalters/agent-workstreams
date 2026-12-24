// Where a block's comments and pending comments show: under their piece, or under the block (the key
// null), which also takes the ones whose piece is gone or may no longer be the same after a change.
import { type BlockView, type Comment, partKey } from "@threadwrangler/contract"
import type { CommentDraft } from "./draft-shapes.ts"
import type { BlockPart } from "./parts.ts"

export function blockNotes(
  block: Pick<BlockView, "changed" | "comments">,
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
  const known = new Set(block.comments.map((t) => t.id))
  const commentsAt = (key: string | null) =>
    block.comments.filter((t) => place(t.anchor, t.status === "outdated") === key)
  // Pending comments that start a comment of their own.
  const freshAt = (key: string | null) =>
    pending.filter(
      (c) => (!c.replyTo || !known.has(c.replyTo)) && place(c.anchor, stale(c.at)) === key,
    )
  // Where the box or the open discussion shows: a reply with its comment and a rewrite with its
  // comment, which may be under the block although their piece is still there.
  const placeOf = (at: { anchor?: string; replyTo?: string; editing?: string }) => {
    const comment = block.comments.find((t) => t.id === at.replyTo)
    if (comment) return place(comment.anchor, comment.status === "outdated")
    const fresh = pending.find((c) => c.id === at.editing)
    return fresh ? place(fresh.anchor, stale(fresh.at)) : place(at.anchor)
  }
  return {
    placeOf,
    stale,
    place,
    commentsAt,
    freshAt,
    repliesTo: (comment: Comment) => pending.filter((c) => c.replyTo === comment.id),
    discussed: (anchor: string | undefined) => {
      const key = place(anchor)
      return pending.some((c) => place(c.anchor, stale(c.at)) === key) || commentsAt(key).length > 0
    },
  }
}

// The anchors that already have a comment, for the mark on a code or diff line: a draft, the box
// being written, or a comment still open.
export function commentedAnchors(
  block: Pick<BlockView, "id" | "comments">,
  pending: CommentDraft[],
  compose: { block: string; anchor?: string } | null,
): Set<string> {
  return new Set([
    ...pending.flatMap((c) => (c.anchor ? [c.anchor] : [])),
    ...block.comments.flatMap((t) => (t.anchor && t.status !== "resolved" ? [t.anchor] : [])),
    ...(compose?.block === block.id && compose.anchor ? [compose.anchor] : []),
  ])
}
