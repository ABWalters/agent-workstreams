// A quoted piece of a block: its highlight on the page, and putting it in the reply.
import type { Drafts } from "./drafts.ts"
import { can, tell } from "./native.ts"

const QUOTE_HIGHLIGHT = "threadwrangler-quote"

// The CSS Custom Highlight API marks the quote without touching the block's DOM. Browsers without
// it simply show no mark.
export function markQuote(range: Range | null) {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return
  if (range) CSS.highlights.set(QUOTE_HIGHLIGHT, new Highlight(range))
  else CSS.highlights.delete(QUOTE_HIGHLIGHT)
}

export function quoteInReply(drafts: Drafts, quote: string) {
  // A shell that owns the composer owns the reply too.
  if (can("drafts")) {
    tell("reply.quote", { quote })
    window.getSelection()?.removeAllRanges()
    return
  }
  const reply = drafts.state().reply
  const gap = reply && !reply.endsWith(" ") ? " " : ""
  drafts.setReply(`${reply}${gap}"${quote}" `)
  window.getSelection()?.removeAllRanges()
  document.querySelector<HTMLInputElement>('input[aria-label="Reply to the agent"]')?.focus()
}
