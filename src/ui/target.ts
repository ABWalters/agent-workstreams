// Commenting on the page: what a finger or the pointer picked. What a tap does, and which
// discussion is open, are the page controller's (page-comments.ts).
import type { PageController, Place } from "@threadwrangler/core"
import { type Accessor, createSignal } from "solid-js"

const TAP_PX = 10
const TAP_MS = 300
// A tap on these keeps its own meaning and never comments.
export const OWN_TAP = [
  "a, button, input, textarea, select, summary, label, iframe, [contenteditable], [data-notes], [data-own-tap]",
  "[role=button], [role=link], [role=tab], [role=tablist], [role=tabpanel], [role=radio]",
  "[role=radiogroup], [role=checkbox], [role=switch], [role=menuitem], [role=toolbar], [role=dialog]",
].join(", ")

// The piece of a block an element sits in, when the block has pieces.
export function partAt(el: Element | null | undefined): { anchor?: string; lead?: string } {
  const part = el?.closest("[data-part]")
  const anchor = part?.getAttribute("data-part")
  return anchor ? { anchor, lead: part?.getAttribute("data-lead") || undefined } : {}
}

export function createPageUi(
  page: Pick<PageController, "comments" | "resolve">,
  // The discussion whose popover is open.
  open: Accessor<Place | null>,
) {
  // The range of the quote a comment box is open on, so its text stays highlighted.
  const [quoteRange, setQuoteRange] = createSignal<Range | null>(null)
  const { tap, close, start, show } = page.comments
  return {
    open,
    setOpen: show,
    tap,
    close,
    start,
    resolve: page.resolve,
    quoteRange,
    setQuoteRange,
  }
}
export type PageUi = ReturnType<typeof createPageUi>

export function isTap(
  down: { x: number; y: number; t: number },
  up: { x: number; y: number; t: number },
): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= TAP_PX && up.t - down.t <= TAP_MS
}
