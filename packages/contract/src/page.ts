// The page and a shell that owns the composer. The shell holds the reply, its pictures and the
// sender; the page holds answers, ticks and comments. Nothing typed into the composer crosses
// until it is sent.
import type { SentSend } from "./types.ts"

// What the page says about itself, for the shell's composer.
export type PageState = {
  // The page needs the whole screen: one of its own fields is focused, or a comment sheet is open.
  hidden: boolean
  finished: boolean
  // Open questions and actions.
  open: number
  // Nothing at all on the page needs you.
  clear: boolean
  // The page's drafts.
  counts: {
    answers: number
    done: number
    left: number
    comments: number
    approvals: number
    rejections: number
    skips: number
    marked: number
  }
  // A picture of an answer is still uploading.
  uploading: boolean
  // Always null. App bundles from before #31 require the field and drop a state without it, which
  // leaves them with no composer at all.
  held: null
  // The sends the hub could not deliver, or that no agent has read.
  undelivered: string[]
  // All of those were delivered and only not read. An older hub's page does not say.
  unread?: boolean
  // What is undelivered waits for an agent to subscribe: there is nothing to retry.
  listenerless?: boolean
  // Replied, and the agent has not written since. An older hub's page does not say.
  sent?: boolean
  // `server` is set by an app that queues the threads of several; a web page knows only its own.
  next: {
    id: string
    server?: string
    title: string
    needs: number
    question: string | null
  } | null
}

// The page's drafts as they travel: the shape of the core's page half.
export type PageDrafts = {
  answers?: Record<string, { choice: string[]; text: string; images?: string[] }>
  done?: string[]
  left?: string[]
  comments?: {
    id: string
    block: string
    quote?: string
    anchor?: string
    text: string
    images?: string[]
    at: string
  }[]
  seen?: Record<string, string>
}

// The comment box the page asks a shell to draw. `key` names what is commented on; `arrow` is
// where that sits, from 0 (left edge of the page) to 1.
export type CommentBox = {
  key: string
  placeholder: string
  action: string
  quote?: string
  text: string
  images: string[]
  arrow: number
}

export type PageCommand =
  // Jump to the first open question; show the pending comments.
  | { type: "answer" }
  | { type: "comments" }
  // The shell's comment box: what is in it now, Add, and Cancel.
  | { type: "comment.text"; key: string; text: string; images: string[] }
  | { type: "comment.add"; key: string; text: string; images: string[] }
  | { type: "comment.close"; key: string }
  // A choice in the shell's own menu over selected text.
  | { type: "selection"; action: "comment" | "quote" }
  // Each is answered by a "page.result" with the same seq.
  | { type: "take"; seq: number }
  | { type: "clear"; seq: number; drafts: PageDrafts }
  | { type: "restore"; seq: number; drafts: PageDrafts }
  // A batch was sent, undone or delivered again: show what is on its way, and read the page anew.
  | { type: "sent"; outgoing?: SentSend[]; gone?: string[] }
  // The items the hub refused, to mark on their blocks; none clears the marks.
  | {
      type: "rejected"
      items: { kind: string; block?: string }[]
      errors: { index: number; error: string }[]
    }

export type PageResult = { seq: number; drafts?: PageDrafts; refused?: string }

// The event the shell raises on the page's window.
export const COMMAND_EVENT = "threadwrangler:command"

type Check = (value: unknown) => boolean
const string: Check = (v) => typeof v === "string"
const number: Check = (v) => typeof v === "number" && Number.isFinite(v)
const boolean: Check = (v) => typeof v === "boolean"
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)
const shape =
  (fields: Record<string, Check>): Check =>
  (v) =>
    record(v) && Object.entries(fields).every(([name, check]) => check(v[name]))
const list =
  (check: Check): Check =>
  (v) =>
    Array.isArray(v) && v.every(check)
const maybe =
  (check: Check): Check =>
  (v) =>
    v === undefined || check(v)
const orNull =
  (check: Check): Check =>
  (v) =>
    v === null || check(v)
const values =
  (check: Check): Check =>
  (v) =>
    record(v) && Object.values(v).every(check)

const DRAFTS = shape({
  answers: maybe(values(shape({ choice: list(string), text: string }))),
  done: maybe(list(string)),
  left: maybe(list(string)),
  comments: maybe(list(shape({ id: string, block: string, text: string, at: string }))),
  seen: maybe(values(string)),
})

const STATE = shape({
  hidden: boolean,
  finished: boolean,
  open: number,
  clear: boolean,
  counts: shape({
    answers: number,
    done: number,
    left: number,
    comments: number,
    approvals: number,
    rejections: number,
    skips: number,
    marked: number,
  }),
  uploading: boolean,
  undelivered: list(string),
  unread: maybe(boolean),
  listenerless: maybe(boolean),
  sent: maybe(boolean),
  next: orNull(
    shape({
      id: string,
      server: maybe(string),
      title: string,
      needs: number,
      question: orNull(string),
    }),
  ),
})

const BOX = shape({
  key: string,
  placeholder: string,
  action: string,
  quote: maybe(string),
  text: string,
  images: list(string),
  arrow: number,
})

export const parseCommentBox = (value: unknown): { box: CommentBox | null } | null =>
  record(value) && orNull(BOX)(value.box) ? { box: value.box as CommentBox | null } : null

export const parsePageState = (value: unknown): PageState | null =>
  STATE(value) ? (value as PageState) : null

const RESULT = shape({ seq: number, drafts: maybe(DRAFTS), refused: maybe(string) })

export const parsePageResult = (value: unknown): PageResult | null =>
  RESULT(value) ? (value as PageResult) : null

const COMMANDS: Record<PageCommand["type"], Check> = {
  answer: () => true,
  comments: () => true,
  "comment.text": shape({ key: string, text: string, images: list(string) }),
  "comment.add": shape({ key: string, text: string, images: list(string) }),
  "comment.close": shape({ key: string }),
  selection: (v) => record(v) && (v.action === "comment" || v.action === "quote"),
  take: shape({ seq: number }),
  clear: shape({ seq: number, drafts: DRAFTS }),
  restore: shape({ seq: number, drafts: DRAFTS }),
  sent: shape({
    outgoing: maybe(list(shape({ id: string, at: string, state: string, items: list(record) }))),
    gone: maybe(list(string)),
  }),
  rejected: shape({
    items: list(shape({ kind: string })),
    errors: list(shape({ index: number, error: string })),
  }),
}

export function parseCommand(value: unknown): PageCommand | null {
  if (!record(value) || typeof value.type !== "string") return null
  if (!Object.hasOwn(COMMANDS, value.type)) return null
  return COMMANDS[value.type as PageCommand["type"]](value) ? (value as PageCommand) : null
}
