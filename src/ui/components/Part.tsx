// One piece of a block with a comment target of its own (see ../parts.ts): the hover "+" in the
// gutter beside it, the ring while it is picked on touch, and its comments right under it.

import type { TreeNode } from "@threadwrangler/contract"
import type { BlockPart } from "@threadwrangler/core"
import type { JSX } from "solid-js"
import { Dynamic } from "solid-js/web"

export type PartSlots = {
  map: Map<TreeNode, BlockPart>
  targeted: (part: BlockPart) => boolean
  // The "+" and the comments on this piece.
  tools: (part: BlockPart) => JSX.Element
}

// Indented pieces (list items, quoted and collapsed content) still put their "+" in the block's
// gutter, so how far in each one sits is read when the pointer or the focus reaches it.
function measure(e: Event & { currentTarget: HTMLElement }) {
  const el = e.currentTarget
  const block = el.closest("[data-block]")
  if (!block) return
  const indent = el.getBoundingClientRect().left - block.getBoundingClientRect().left
  if (indent > 0) el.style.setProperty("--indent", `${indent}px`)
}

export function PartShell(props: {
  part: BlockPart
  slots: PartSlots
  as?: "li"
  class?: string
  children: JSX.Element
  // Content that follows the piece's comments: a list item's own sub-list.
  after?: JSX.Element
}) {
  return (
    <Dynamic
      component={props.as ?? "div"}
      class={`part relative ${props.class ?? ""}`}
      data-part={props.part.anchor}
      data-lead={props.part.lead}
      data-targeted={props.slots.targeted(props.part)}
      onPointerEnter={measure}
      onFocusIn={measure}
    >
      {props.children}
      {props.slots.tools(props.part)}
      {props.after}
    </Dynamic>
  )
}
