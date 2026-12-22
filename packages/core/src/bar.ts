// The bottom bar's one primary action, from one set of facts (a capsule
// whose rightmost button, the CTA, changes with the state and never moves). Pure.
//   answer  questions are open, nothing staged: jumps to the first one          (cobalt)
//   step    answers are staged, questions remain: jumps to the next one; Send
//           sits beside it as an extra                                          (cobalt)
//   send    something written is staged, or nothing is left to answer: Send     (ink)
//   next    the page has nothing for you: on to the next workstream             (cobalt)
//   home    the page has nothing for you and no other does: back to Home        (ink)
import type { Counts } from "./draft-shapes.ts"

export type BarKind = "answer" | "step" | "send" | "next" | "home"
export type BarTone = "accent" | "ink" | "off"

export type BarInput = {
  // Open questions and actions on this page that are still yours to answer.
  open: number
  counts: Counts
  finished: boolean
  // A send was not delivered: its retry is on the Sent card, so nothing else leads on.
  failed: boolean
  // Another workstream needs you.
  hasNext: boolean
}

export type BarState = {
  kind: BarKind
  tone: BarTone
  disabled: boolean
  // The reply field is shown (a finished page has none).
  reply: boolean
  // Send sits beside the CTA (answers staged, questions remain).
  extra: boolean
}

export const staged = (c: Counts) => c.answers + c.done + c.left + c.comments + (c.reply ? 1 : 0)

export function barState(i: BarInput): BarState {
  const total = staged(i.counts)
  const written = i.counts.comments > 0 || i.counts.reply
  const asking = !i.finished && i.open > 0
  const reply = !i.finished
  if (i.finished) return leave(i, reply)
  if (total > 0 && (!asking || written)) {
    return { kind: "send", tone: "ink", disabled: false, reply, extra: false }
  }
  if (asking) {
    return {
      kind: total > 0 ? "step" : "answer",
      tone: "accent",
      disabled: false,
      reply,
      extra: total > 0,
    }
  }
  if (i.failed) return { kind: "send", tone: "off", disabled: true, reply, extra: false }
  return leave(i, reply)
}

const leave = (i: BarInput, reply: boolean): BarState =>
  i.hasNext
    ? { kind: "next", tone: "accent", disabled: false, reply, extra: false }
    : { kind: "home", tone: "ink", disabled: false, reply, extra: false }

// What Send carries, for its tooltip: "Sends: 2 answers, 1 comment and your reply".
export function sendTip(c: Counts): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  const parts = [
    ...(c.answers ? [n(c.answers, "answer", "answers")] : []),
    ...(c.done ? [`${c.done} marked done`] : []),
    ...(c.left ? [`${c.left} left out`] : []),
    ...(c.comments ? [n(c.comments, "comment", "comments")] : []),
    ...(c.reply ? ["your reply"] : []),
  ]
  if (parts.length === 0) return "Nothing to send"
  const last = parts.pop()
  return `Sends: ${parts.length ? `${parts.join(", ")} and ` : ""}${last}`
}
