// The app's one-row reply bar: the short words on its buttons, what a screen reader says for them,
// and the line above. A line shows only when there is something to say.
import type { ComposerAction } from "./composer.ts"
import type { Counts } from "./draft-shapes.ts"
import type { ReplyView } from "./reply-view.ts"

const some = (n: number, one: string) => (n === 0 ? [] : [`${n} ${one}${n === 1 ? "" : "s"}`])

type Staged = Omit<Counts, "reply">

const parts = (c: Staged) => [
  ...some(c.answers, "answer"),
  ...some(c.approvals, "approval"),
  ...some(c.rejections, "rejection"),
  ...some(c.skips, "skip"),
  ...(c.marked ? [`${c.marked} marked sent`] : []),
  ...(c.done ? [`${c.done} done`] : []),
  ...(c.left ? [`${c.left} left out`] : []),
  ...some(c.comments, "comment"),
]

const listed = (words: string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`

// Everything besides the message that Send carries.
export const carried = (c: Staged) =>
  c.answers + c.approvals + c.rejections + c.skips + c.marked + c.done + c.left + c.comments

// Whether the reply bar shows its tools (the plus and the mic). At rest it is the field and the action
// only; the tools come in when the field has focus, or while something is in progress.
export function composerExpanded(s: {
  focused: boolean
  // A draft, or pictures attached or still uploading.
  drafted: boolean
  // A recording, or its text being written.
  voice: boolean
  // A failed send, an error or a line that waits for a word.
  problem: boolean
}): boolean {
  return s.focused || s.drafted || s.voice || s.problem
}

export type BarButton = {
  action: ComposerAction
  // Empty for a bare arrow, or a count beside one.
  word: string
  count: number | null
  // What a screen reader says.
  label: string
}

export type ReplyBarModel = {
  // The questions left to answer: shown where the plus comes in, while the bar is at rest.
  asks: { count: number; label: string } | null
  primary: BarButton
  // The quiet outlined second action.
  also: BarButton | null
  line: { words: string; comments: boolean } | null
}

export function replyBar(
  view: Pick<ReplyView, "model">,
  counts: Staged,
  written: { text: boolean; pictures: number },
): ReplyBarModel {
  const { model } = view
  const n = carried(counts)
  const message = [
    ...(written.text ? ["your reply"] : []),
    ...(written.pictures ? some(written.pictures, "picture") : []),
  ]
  const sendLabel = `Send ${listed([...message, ...parts(counts)])}`.trim()
  const typed = message.length > 0

  const button = (): BarButton => {
    const { action, label, badge } = model.primary
    if (action === "send") {
      return {
        action,
        word: typed ? "" : "Send",
        count: typed ? null : n || null,
        label: sendLabel,
      }
    }
    const said =
      action === "answer" && badge !== null
        ? `Answer ${badge} question${badge === 1 ? "" : "s"}`
        : action === "answer"
          ? "Next question"
          : action === "next"
            ? `Next thread${badge === null ? "" : `, ${badge} need you`}`
            : label
    // "Answer" has its count in the plus's place, not on the button.
    return { action, word: label, count: action === "answer" ? null : badge, label: said }
  }
  const second = model.secondary
  const also: BarButton | null = !second
    ? null
    : second.action === "send"
      ? { action: "send", word: "", count: n, label: sendLabel }
      : { action: "answer", word: "", count: second.badge, label: `Answer ${second.badge}` }

  const kinds = parts(counts)
  const line =
    typed && n > 0
      ? { words: `Goes with your ${listed(kinds)}`, comments: false }
      : !typed && counts.comments > 0 && kinds.length > 1
        ? { words: listed(kinds), comments: true }
        : null
  const open = model.asks
  const asks = open
    ? { count: open, label: `${open} question${open === 1 ? "" : "s"} to answer` }
    : null
  return { asks, primary: button(), also, line }
}
