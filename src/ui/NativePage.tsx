// The page's half when a native shell owns the composer: nothing is rendered here. The page says
// what it holds and answers for its own drafts.
import type { PageCommand, PageState, SentSend } from "@status-hub/contract"
import { answerDrafts, type NextWorkstream } from "@status-hub/core"
import { createEffect, createSignal, onCleanup } from "solid-js"
import { replied } from "../shared/sent.ts"
import { uploadsBlocked } from "./attachments.ts"
import type { Drafts } from "./drafts.ts"
import { onCommand, tell } from "./native.ts"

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
  drafts: Drafts
  // The page has been read.
  finished: boolean
  open: number
  clear: boolean
  next: NextWorkstream | null
  sends: SentSend[]
  // A comment box or sheet is open on the page.
  covered: boolean
  onAnswer: () => void
  onComments: () => void
  onSent: () => void
  onRejected: (rejected: Extract<PageCommand, { type: "rejected" }>) => void
}) {
  const typing = typingSignal()
  const state = (): PageState => {
    const counts = props.drafts.counts()
    return {
      hidden: typing() || props.covered,
      finished: props.finished,
      open: props.open,
      clear: props.clear,
      counts: {
        answers: counts.answers,
        done: counts.done,
        left: counts.left,
        comments: counts.comments,
        approvals: counts.approvals,
        rejections: counts.rejections,
        skips: counts.skips,
        marked: counts.marked,
      },
      uploading: uploadsBlocked(props.drafts.workstream),
      held: props.sends.find((s) => s.state === "held")?.id ?? null,
      undelivered: props.sends.filter((s) => s.state === "undelivered").map((s) => s.id),
      sent: replied(props.sends),
      next: props.next,
    }
  }
  let last = ""
  createEffect(() => {
    const now = state()
    const text = JSON.stringify(now)
    if (text !== last) tell("page.state", now)
    last = text
  })

  const run = (c: PageCommand) => {
    if (c.type === "answer") props.onAnswer()
    else if (c.type === "comments") props.onComments()
    else if (c.type === "sent") props.onSent()
    else if (c.type === "rejected") props.onRejected(c)
    else {
      const why = uploadsBlocked(props.drafts.workstream) ? "A picture is still uploading." : null
      const result = answerDrafts(c, props.drafts, why)
      if (result) tell("page.result", result)
    }
  }
  onCleanup(onCommand(run))
  return null
}
