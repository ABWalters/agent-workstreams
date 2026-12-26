// The reply composer's words: the one primary action (bar.ts decides which) and what each client
// writes on it. The web's Dock and the app's native composer both read this.
import { type BarInput, type BarKind, type BarTone, barState } from "./bar.ts"
import type { Counts } from "./draft-shapes.ts"
import type { NextThread } from "./next.ts"

// "Send 3 answers + 2 comments": the one Send says what it sends.
export function sendLabel(c: Counts): string {
  const parts: string[] = []
  if (c.answers) parts.push(`${c.answers} ${c.answers === 1 ? "answer" : "answers"}`)
  if (c.approvals) parts.push(`${c.approvals} ${c.approvals === 1 ? "approval" : "approvals"}`)
  if (c.rejections) parts.push(`${c.rejections} ${c.rejections === 1 ? "rejection" : "rejections"}`)
  if (c.skips) parts.push(`${c.skips} ${c.skips === 1 ? "skip" : "skips"}`)
  if (c.marked) parts.push(`${c.marked} marked sent`)
  if (c.done) parts.push(`${c.done} done`)
  if (c.left) parts.push(`${c.left} left out`)
  if (c.comments) parts.push(`${c.comments} ${c.comments === 1 ? "comment" : "comments"}`)
  if (c.reply) parts.push("reply")
  return parts.length ? `Send ${parts.join(" + ")}` : "Send"
}

// Where the way on leads when nothing is left to answer or send here.
export function homeWords(finished: boolean, clear: boolean): { long: string; short: string } {
  if (finished) return { long: "Done · back to Home", short: "Done · Home" }
  if (clear) return { long: "Home", short: "Home" }
  return { long: "Back to Home", short: "Home" }
}

export type ComposerAction = "answer" | "send" | "next" | "home"

export type ComposerModel = {
  kind: BarKind
  tone: BarTone
  // The message field is shown (a finished page has none).
  reply: boolean
  placeholder: string
  primary: {
    action: ComposerAction
    label: string
    // Open questions on "Answer", or how many need you on the next thread.
    badge: number | null
    disabled: boolean
  }
  // Questions still open here while the bar leads to them; 0 otherwise.
  asks: number
  // The quiet second action, when questions remain: Send what is staged, or Answer after a reply.
  secondary: { action: "send" | "answer"; label: string; badge: number | null } | null
}

export function composerModel(
  input: Omit<BarInput, "hasNext"> & { next: NextThread | null; clear: boolean },
): ComposerModel {
  const bar = barState({ ...input, hasNext: input.next !== null })
  const primary = (action: ComposerAction, label: string, badge: number | null = null) => ({
    action,
    label,
    badge,
    disabled: bar.disabled,
  })
  const next = bar.kind === "next" ? input.next : null
  return {
    kind: bar.kind,
    tone: bar.tone,
    reply: bar.reply,
    asks: bar.kind === "answer" || bar.kind === "step" ? input.open : 0,
    placeholder: bar.kind === "next" || bar.kind === "home" ? "Reply…" : "Reply to the agent…",
    primary: next
      ? primary("next", "Next", next.needs || null)
      : bar.kind === "send"
        ? primary("send", sendLabel(input.counts))
        : bar.kind === "answer"
          ? primary("answer", "Answer", input.open)
          : bar.kind === "step"
            ? primary("answer", "Next")
            : primary("home", homeWords(input.finished, input.clear).short),
    secondary:
      bar.extra === "send"
        ? { action: "send", label: sendLabel(input.counts), badge: null }
        : bar.extra === "answer"
          ? { action: "answer", label: "Answer", badge: input.open }
          : null,
  }
}
