// The page's half of commenting when the shell draws the box: it says what is commented on, keeps
// what is typed, brings the piece to just above the box, and answers the shell's selection menu.
import type { CommentBox, PageCommand } from "@threadwrangler/contract"
import { partWord } from "@threadwrangler/contract"
import { commentKey, composeWords, type Place } from "@threadwrangler/core"
import { createEffect, createMemo, onCleanup } from "solid-js"
import type { Drafts } from "./drafts.ts"
import { onCommand, tell } from "./native.ts"
import { quoteInReply } from "./quote.ts"
import { type PageUi, partAt } from "./target.ts"

const GAP = 10

const kindOf = (anchor: string | undefined) =>
  anchor ? partWord(anchor.split(":")[1] as Parameters<typeof partWord>[0]) : "block"

// What the box points at: the quote, the piece, or the block.
function target(place: Place, quote: Range | null): Element | Range | null {
  if (quote) return quote
  const block = document.getElementById(`block-${place.block}`)
  const piece = [...(block?.querySelectorAll("[data-part]") ?? [])].find(
    (el) => el.getAttribute("data-part") === place.anchor,
  )
  return piece ?? block
}

// The words selected on the page, with the block and piece they are in.
function selection(): (Place & { quote: string; range: Range }) | null {
  const chosen = window.getSelection()
  const quote = chosen?.toString().trim().slice(0, 500) ?? ""
  if (!chosen || !quote || chosen.rangeCount === 0) return null
  const range = chosen.getRangeAt(0)
  const at = range.commonAncestorContainer
  const el = at instanceof Element ? at : at.parentElement
  const frame = el?.closest(".block-body")?.closest("[data-block]")
  // A read-only block takes no comment and offers no quote, whatever the app's menu shows.
  if (frame?.hasAttribute("data-readonly")) return null
  const block = frame?.getAttribute("data-block")
  return block ? { block, anchor: partAt(el).anchor, quote, range: range.cloneRange() } : null
}

export function NativeComments(props: { drafts: Drafts; ui: PageUi }) {
  const compose = () => props.drafts.state().compose
  const key = createMemo(() => {
    const c = compose()
    return c ? commentKey(c) : null
  })
  const shownAt = () => target(compose() ?? { block: "" }, props.ui.quoteRange())
  // Just above the box, which is just under the web view. A comment's popover goes there instead.
  const reveal = () => {
    if (!compose()) return
    const at = document.querySelector("[data-popover]") ?? shownAt()
    const rect = at?.getBoundingClientRect()
    if (rect) window.scrollBy?.({ top: rect.bottom - (window.innerHeight - GAP) })
  }

  let sent: string | null = null
  createEffect(() => {
    const c = compose()
    const at = key()
    if (!c || !at) {
      if (sent !== null) tell("comment.box", { box: null })
      sent = null
      return
    }
    // Typing is the shell's: only a new box is sent.
    if (at === sent) return
    sent = at
    // A whole piece's words are already highlighted: only chosen words are quoted in the box.
    const pointed = shownAt()
    const lead = pointed && "getAttribute" in pointed ? pointed.getAttribute("data-lead") : null
    const quote = c.replyTo || c.quote === lead ? undefined : c.quote
    const words = composeWords({ ...c, quote }, kindOf(c.anchor))
    const rect = pointed?.getBoundingClientRect()
    const mid = rect ? (rect.left + rect.width / 2) / (window.innerWidth || 1) : 0.5
    const box: CommentBox = {
      key: at,
      ...words,
      ...(quote ? { quote } : {}),
      text: c.text,
      images: c.images ?? [],
      arrow: Math.min(1, Math.max(0, mid)),
    }
    tell("comment.box", { box })
    queueMicrotask(reveal)
  })

  const run = (command: PageCommand) => {
    if (command.type === "selection") {
      const found = selection()
      if (!found) return
      if (command.action === "quote") return quoteInReply(props.drafts, found.quote)
      props.ui.setOpen(null)
      props.ui.setQuoteRange(found.range)
      props.drafts.startCompose(found.block, found.quote, found.anchor)
      window.getSelection()?.removeAllRanges()
      return
    }
    if (!("key" in command) || command.key !== key()) return
    if (command.type === "comment.close") return props.drafts.cancelCompose()
    props.drafts.setComposeText(command.text)
    props.drafts.setComposeImages(command.images)
    if (command.type === "comment.add") props.drafts.addComment()
  }
  onCleanup(onCommand(run))
  window.addEventListener("resize", reveal)
  onCleanup(() => window.removeEventListener("resize", reveal))
  return null
}
