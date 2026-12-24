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
  compose: { quote?: string; thread?: string; editing?: string },
  kind = "block",
): { placeholder: string; action: string } {
  if (compose.editing) return { placeholder: "Edit your comment…", action: "Save" }
  if (compose.thread) return { placeholder: "Reply…", action: "Add reply" }
  const what = compose.quote ? "this text" : `this ${kind}`
  return { placeholder: `Comment on ${what}…`, action: "Add comment" }
}

// The pending comment after `last`, round again at the end.
export function nextPending<T extends { id: string }>(list: T[], last: string | null): T | null {
  const at = list.findIndex((c) => c.id === last)
  return list[(at + 1) % list.length] ?? null
}
