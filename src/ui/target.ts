// What the user has picked to comment on, on a phone: tapping a block selects it, selecting text
// inside a block selects a quote. One target at a time per page. The action bar acts on it; the
// comment sheet and thread sheet open from it. Desktop never sets one (it has the hover "+" and
// the selection pop-up).
import { createSignal } from "solid-js"

// `anchor` names a piece of the block (shared/anchor.ts) and `lead` is its text; `quote` is text
// the user selected.
export type Target = {
  block: string
  anchor?: string
  lead?: string
  quote?: string
  range?: Range
}
// The thread sheet's scope: one block's comments, or every pending comment on the page.
export type ThreadScope = { block: string } | "all"

const TAP_PX = 10
const TAP_MS = 300
const QUOTE_MAX = 500
const SELECTION_DEBOUNCE_MS = 250
// A tap on these keeps its own meaning and never selects the block.
export const OWN_TAP = [
  "a, button, input, textarea, select, summary, label, iframe, [contenteditable], [data-notes], [data-own-tap]",
  "[role=button], [role=link], [role=tab], [role=tablist], [role=tabpanel], [role=radio]",
  "[role=radiogroup], [role=checkbox], [role=switch], [role=menuitem], [role=toolbar], [role=dialog]",
].join(", ")

// The piece of a block an element sits in, when the block has pieces.
export function partAt(el: Element | null | undefined): Pick<Target, "anchor" | "lead"> {
  const part = el?.closest("[data-part]")
  const anchor = part?.getAttribute("data-part")
  return anchor ? { anchor, lead: part?.getAttribute("data-lead") || undefined } : {}
}

export function createPageUi() {
  const [target, setTarget] = createSignal<Target | null>(null)
  const [thread, setThread] = createSignal<ThreadScope | null>(null)
  // The range of the quote that a comment sheet is open on, so its text stays highlighted.
  const [quoteRange, setQuoteRange] = createSignal<Range | null>(null)
  return { target, setTarget, thread, openThread: setThread, quoteRange, setQuoteRange }
}
export type PageUi = ReturnType<typeof createPageUi>

export function isTap(
  down: { x: number; y: number; t: number },
  up: { x: number; y: number; t: number },
): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= TAP_PX && up.t - down.t <= TAP_MS
}

const elementOf = (node: Node | null): Element | null =>
  node?.nodeType === 1 ? (node as Element) : (node?.parentElement ?? null)

// Page-level listeners for the touch target: a tap away from every block clears it, and a text
// selection inside one block's body makes that quote the target (debounced so the handles can be
// dragged). Returns the cleanup. Only call this on a coarse pointer.
export function watchTarget(ui: PageUi): () => void {
  let down: { x: number; y: number; t: number } | null = null
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, t: e.timeStamp }
  }
  const onUp = (e: PointerEvent) => {
    const d = down
    down = null
    if (!d || !isTap(d, { x: e.clientX, y: e.clientY, t: e.timeStamp })) return
    const el = elementOf(e.target as Node)
    if (el?.closest("[data-block], [data-action-bar], [role=dialog]")) return
    ui.setTarget(null)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const onSelection = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const selection = window.getSelection()
      const text = selection?.toString().trim() ?? ""
      const current = ui.target()
      if (!selection || !text || selection.rangeCount === 0) {
        // The selection went away: keep the block or piece, drop its quote.
        if (current?.quote !== undefined) {
          const { block, anchor, lead } = current
          ui.setTarget({ block, anchor, lead })
        }
        return
      }
      const range = selection.getRangeAt(0)
      const at = elementOf(range.commonAncestorContainer)
      if (at?.closest("[data-notes]")) return
      const body = at?.closest(".block-body")
      const block = body?.closest("[data-block]")?.getAttribute("data-block")
      if (!block) return
      const { anchor } = partAt(at)
      ui.setTarget({ block, anchor, quote: text.slice(0, QUOTE_MAX), range: range.cloneRange() })
    }, SELECTION_DEBOUNCE_MS)
  }
  document.addEventListener("pointerdown", onDown)
  document.addEventListener("pointerup", onUp)
  document.addEventListener("selectionchange", onSelection)
  return () => {
    clearTimeout(timer)
    document.removeEventListener("pointerdown", onDown)
    document.removeEventListener("pointerup", onUp)
    document.removeEventListener("selectionchange", onSelection)
  }
}
