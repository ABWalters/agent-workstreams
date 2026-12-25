import type { MessageContent, MessageDecision } from "@threadwrangler/contract"

// The shapes of unsent drafts. The store that holds them is still the web's (src/ui/drafts.ts).
// `images` are asset names of pictures uploaded with the draft (see attachments.ts).
// `skipped` is a draft too: the user's choice not to answer, with nothing else in it.
export type AnswerDraft = { choice: string[]; text: string; images?: string[]; skipped?: boolean }
// `at` is when the draft was written: a block changed after it is flagged on the page.
export type CommentDraft = {
  id: string
  block: string
  quote?: string
  anchor?: string
  // The comment this replies to; absent on a comment that starts one.
  replyTo?: string
  text: string
  images?: string[]
  at: string
}
// `editing` is the pending comment this box rewrites, when it was opened with Edit.
export type Compose = {
  block: string
  quote?: string
  anchor?: string
  replyTo?: string
  text: string
  images?: string[]
  editing?: string
}
// A decision on a message not yet sent, the user's changes to it, and whether they opened it in
// their own app.
export type MessageDraft = {
  decision?: MessageDecision
  edit?: MessageContent
  note?: string
  opened?: boolean
}
export type Stored = {
  messages: Record<string, MessageDraft>
  answers: Record<string, AnswerDraft>
  done: string[]
  // Plan steps left out, as "block/step" keys.
  left: string[]
  comments: CommentDraft[]
  compose: Compose | null
  reply: string
  replyImages: string[]
  // The fingerprint of the Ask (or ActionRequired) each answer and tick was made on, by answerKey.
  // The batch sends it, so the hub applies the answer only to the version the user saw.
  seen: Record<string, string>
}

export type Counts = {
  answers: number
  done: number
  left: number
  comments: number
  approvals: number
  rejections: number
  skips: number
  // Messages the user says they sent themselves.
  marked: number
  reply: boolean
}
