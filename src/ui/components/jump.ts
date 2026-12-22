// Jumping to a block of the page, for the Needs-you sliver and the bottom bar.
import { ASK_SELECT } from "../ask-selection.ts"
import { REVEAL } from "../sent.ts"

const FOCUSABLE = 'button, input, textarea, select, [href], [tabindex]:not([tabindex="-1"])'
const GLOW_MS = 1600

// Scrolls to a block, flashes it and focuses its first control. A question of an Asks group selects
// that question and focuses its option (the group does that). Returns false if the block is not on
// the page (it was removed since the list was made).
export function jumpToBlock(id: string, question?: string): boolean {
  // Open a fold that hides the block first, so it can be focused and seen.
  document.dispatchEvent(new CustomEvent(REVEAL, { detail: id }))
  if (question)
    document.dispatchEvent(new CustomEvent(ASK_SELECT, { detail: { block: id, question } }))
  const el = document.getElementById(`block-${id}`)
  if (!el) return false
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  // Centred when it fits what is visible (the keyboard takes part of it), else from its top.
  const room = window.visualViewport?.height ?? window.innerHeight
  const block = el.getBoundingClientRect().height > room * 0.6 ? "start" : "center"
  el.scrollIntoView({ block, behavior: reduce ? "auto" : "smooth" })
  el.classList.remove("block-glow")
  void el.offsetWidth
  el.classList.add("block-glow")
  setTimeout(() => el.classList.remove("block-glow"), GLOW_MS)
  if (!question) {
    const first = el.querySelector(".md-keep")?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? el.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true })
  }
  return true
}
