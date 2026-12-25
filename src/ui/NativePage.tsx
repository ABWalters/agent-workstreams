// The page's half when a native shell owns the composer: nothing is rendered here. The page
// controller says what the page holds and answers for its drafts; this passes it what only the
// browser knows, and keeps the commands that act on the view.
import type { PageCommand } from "@threadwrangler/contract"
import type { NextThread, PageController } from "@threadwrangler/core"
import { createEffect, createSignal, onCleanup, onMount } from "solid-js"
import { uploadsBlocked } from "./attachments.ts"
import { onCommand } from "./native.ts"

const TYPING = 'textarea, [contenteditable="true"], input:not([type=checkbox]):not([type=radio])'

// Whether one of the page's own fields has the keyboard.
function typingSignal() {
  const [typing, setTyping] = createSignal(false)
  const check = () => setTyping(document.activeElement?.matches?.(TYPING) ?? false)
  const later = () => setTimeout(check, 80)
  document.addEventListener("focusin", check)
  document.addEventListener("focusout", later)
  onCleanup(() => {
    document.removeEventListener("focusin", check)
    document.removeEventListener("focusout", later)
  })
  return typing
}

export function NativePage(props: {
  thread: string
  page: PageController
  next: NextThread | null
  // A comment box or sheet is open on the page.
  covered: boolean
  // A command about the page's drafts or sends, for the controller.
  command: (command: PageCommand) => void
  onAnswer: () => void
  onComments: () => void
  onSent: (command: Extract<PageCommand, { type: "sent" }>) => void
  onRejected: (rejected: Extract<PageCommand, { type: "rejected" }>) => void
}) {
  const typing = typingSignal()
  createEffect(() => props.page.setNext(props.next))
  createEffect(() => props.page.setTyping(typing() || props.covered))
  // An upload starting or ending changes what Send may do.
  createEffect(() => {
    uploadsBlocked(props.thread)
    props.page.announce()
  })
  onMount(() => props.page.announce())

  const run = (c: PageCommand) => {
    if (c.type === "answer") props.onAnswer()
    else if (c.type === "comments") props.onComments()
    else if (c.type === "rejected") props.onRejected(c)
    else {
      // What is on its way is noted first, so the controller's read already counts it.
      if (c.type === "sent") props.onSent(c)
      // The comment box and the selection are NativeComments'.
      if (!("key" in c) && c.type !== "selection") props.command(c)
    }
  }
  onCleanup(onCommand(run))
  return null
}
