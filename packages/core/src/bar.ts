// The bottom bar's one primary action, from one set of facts (a capsule
// whose rightmost button, the CTA, changes with the state and never moves). Pure.
//   answer  questions are open, nothing staged: jumps to the first one          (cobalt)
//   step    answers are staged, questions remain: jumps to the next one; Send
//           sits beside it as an extra                                          (cobalt)
//   next/home after a send, until the agent writes, the way on leads even with questions still
//           open; Answer sits beside it as an extra
//   send    something written is staged, or nothing is left to answer: Send     (ink)
//   next    the page has nothing for you: on to the next thread             (cobalt)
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
  // You replied and the agent has not written since (the send is held or waiting).
  sent: boolean
  // Another thread needs you.
  hasNext: boolean
}

export type BarState = {
  kind: BarKind
  tone: BarTone
  disabled: boolean
  // The reply field is shown.
  reply: boolean
  // Beside the CTA: Send (answers staged, questions remain) or Answer (replied, questions remain).
  extra: "send" | "answer" | null
}

export const staged = (c: Counts) =>
  c.answers + decisions(c) + c.done + c.left + c.comments + (c.reply ? 1 : 0)

const decisions = (c: Counts) => c.approvals + c.rejections + c.skips + c.marked

export function barState(i: BarInput): BarState {
  const total = staged(i.counts)
  const written = i.counts.comments > 0 || i.counts.reply
  const asking = !i.finished && i.open > 0
  const reply = true
  // A finished page takes only a message, which reopens it; until one is written, the way on leads.
  if (i.finished) {
    return i.counts.reply
      ? { kind: "send", tone: "ink", disabled: false, reply, extra: null }
      : leave(i, reply)
  }
  if (total > 0 && (!asking || written)) {
    return { kind: "send", tone: "ink", disabled: false, reply, extra: null }
  }
  if (asking) {
    if (i.sent && total === 0) return { ...leave(i, reply), extra: "answer" }
    return {
      kind: total > 0 ? "step" : "answer",
      tone: "accent",
      disabled: false,
      reply,
      extra: total > 0 ? "send" : null,
    }
  }
  if (i.failed) return { kind: "send", tone: "off", disabled: true, reply, extra: null }
  return leave(i, reply)
}

const leave = (i: BarInput, reply: boolean): BarState =>
  i.hasNext
    ? { kind: "next", tone: "accent", disabled: false, reply, extra: null }
    : { kind: "home", tone: "ink", disabled: false, reply, extra: null }

// What Send carries, for its tooltip: "Sends: 2 answers, 1 comment and your reply".
export function sendTip(c: Counts): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  const parts = [
    ...(c.answers ? [n(c.answers, "answer", "answers")] : []),
    ...(c.approvals ? [n(c.approvals, "approval", "approvals")] : []),
    ...(c.rejections ? [n(c.rejections, "rejection", "rejections")] : []),
    ...(c.skips ? [n(c.skips, "skip", "skips")] : []),
    ...(c.marked ? [`${c.marked} marked sent`] : []),
    ...(c.done ? [`${c.done} marked done`] : []),
    ...(c.left ? [`${c.left} left out`] : []),
    ...(c.comments ? [n(c.comments, "comment", "comments")] : []),
    ...(c.reply ? ["your reply"] : []),
  ]
  if (parts.length === 0) return "Nothing to send"
  const last = parts.pop()
  return `Sends: ${parts.length ? `${parts.join(", ")} and ` : ""}${last}`
}
