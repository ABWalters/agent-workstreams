// What a <Message> card shows: the decided text, else the user's edit, else the agent's draft, and
// what it is compared with.
import {
  type BlockView,
  contentOf,
  contentProblem,
  type MessageContent,
  type MessageState,
  sameContent,
} from "@threadwrangler/contract"
import type { MessageDraft } from "./draft-shapes.ts"

const LONG_CHARS = 700
const LONG_LINES = 16

export function messageView(block: BlockView, draft: MessageDraft = {}) {
  const spec = block.interactive?.type === "message" ? block.interactive : undefined
  const state: MessageState = block.message ?? {
    status: "waiting",
    content: spec ? contentOf(spec) : { to: "", body: "" },
    edited: false,
  }
  const email = spec?.channel === "email"
  const app = email ? undefined : spec?.app
  const noun = email ? "Email" : `${app} message`
  const original = contentOf(spec ?? { to: "", body: "" })
  const settled = ["sent", "rejected", "skipped", "approved"].includes(state.status)
  const shown = settled ? state.content : (draft.edit ?? state.content)
  const edited = !sameContent(shown, original) || state.edited
  let old: MessageContent | undefined
  if (state.status === "changed" && !draft.edit) old = state.previous
  else if (!settled && draft.edit && edited) old = original
  const open = !block.answered
  // The agent cannot send this: the user does, from their own app.
  const theirs = spec?.send === "user" || state.status === "failed"
  const title = () => {
    if (state.status === "changed") return `${noun} to approve again`
    if (draft.decision === "approve" || state.status === "approved") return `${noun} approved`
    if (open && theirs) return `${noun} for you to send`
    return open ? `${noun} to approve` : noun
  }
  return {
    spec,
    state,
    email,
    app,
    noun,
    shown,
    old,
    edited,
    open,
    theirs,
    title: title(),
    problem: contentProblem(email ? "email" : "chat", shown),
    long: shown.body.length > LONG_CHARS || shown.body.split("\n").length > LONG_LINES,
    // One row instead of the card.
    done: state.status === "sent" || state.status === "rejected" || state.status === "skipped",
  }
}

export type MessageView = ReturnType<typeof messageView>

// What a staged decision says of itself until Send.
export function stagedWords(decision: MessageDraft["decision"], edited: boolean): string {
  if (decision === "reject") return "Rejected"
  if (decision === "skip") return "Skipped"
  if (decision === "sent") return "Marked as sent"
  return edited ? "Approved with your edits" : "Approved"
}
