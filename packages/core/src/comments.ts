// Commenting rules every client shares: what a tap on a block does, what the comment box asks for,
// and stepping through the pending comments.
import type { Compose } from "./draft-shapes.ts"

// A place a comment can be on: a block, or one piece of it.
export type Place = { block: string; anchor?: string }

export const samePlace = (a: Place, b: Place) => a.block === b.block && a.anchor === b.anchor

// Text or a picture is never thrown away by a tap elsewhere.
export const typedIn = (compose: Compose | null) =>
  !!compose && (compose.text.trim() !== "" || !!compose.images?.length)

export type TapDo = "ignore" | "close" | "discussion" | "compose"

// A tap on a place (`at`), or away from every one (null). `open` is the discussion shown now;
// `discussed` says the tapped place has comments already, which are read before writing more.
export function commentTap(
  now: { open: Place | null; compose: Compose | null },
  at: Place | null,
  discussed: boolean,
): TapDo {
  if (typedIn(now.compose)) return "ignore"
  const current = now.compose ?? now.open
  if (!at) return current ? "close" : "ignore"
  if (current && samePlace(current, at)) return "close"
  return discussed ? "discussion" : "compose"
}

export function composeWords(
  compose: { quote?: string; replyTo?: string; editing?: string },
  kind = "block",
): { placeholder: string; action: string } {
  if (compose.editing) return { placeholder: "Edit your comment…", action: "Save" }
  if (compose.replyTo) return { placeholder: "Reply…", action: "Add reply" }
  const what = compose.quote ? "this text" : `this ${kind}`
  return { placeholder: `Comment on ${what}…`, action: "Add comment" }
}

// Which box this is: typing in it keeps the key, another place or comment changes it.
export const commentKey = (c: Compose) =>
  [c.block, c.anchor, c.replyTo, c.editing, c.quote].map((v) => v ?? "").join("|")

// The pending comment after `last`, round again at the end.
export function nextPending<T extends { id: string }>(list: T[], last: string | null): T | null {
  const at = list.findIndex((c) => c.id === last)
  return list[(at + 1) % list.length] ?? null
}

// Where a pending comment shows now: a reply with its comment, and a comment on a piece of a block
// that changed after it was written under the whole block.
export function commentPlace(
  comment: { block: string; anchor?: string; replyTo?: string; at: string },
  blocks: {
    id: string
    changed: string | null
    comments: { id: string; anchor?: string; status: string }[]
  }[],
): Place {
  const block = blocks.find((b) => b.id === comment.block)
  const parent = block?.comments.find((t) => t.id === comment.replyTo)
  if (parent) {
    const anchor = parent.status === "outdated" ? undefined : parent.anchor
    return { block: comment.block, anchor }
  }
  const stale = !!block?.changed && comment.at < block.changed
  return { block: comment.block, anchor: stale ? undefined : comment.anchor }
}
