// Wire types shared by the server, the viewer and native clients.

import type { FileEntry } from "./files.ts"
import type { PageChanges, ReadCounts } from "./reads.ts"
import { displayStatus } from "./status.ts"

export const STATES = ["active", "waiting", "blocked", "finished"] as const
export type ThreadState = (typeof STATES)[number]

// Sent as a snooze's `until` to wait for the agent's reply instead of a time.
export const UNTIL_REPLY = "reply"

export type Thread = {
  id: string
  title: string
  state: ThreadState
  summary: string
  // When the summary last changed. Absent on a thread from before it was recorded.
  summaryAt?: string
  // The outcome the thread is for, and the outcomes on the way to it. Only the agent writes them.
  goal?: string
  milestones?: Milestone[]
  // The root session (the main chat) that answers go to; `createdBy` is the session that made it.
  owner: string | null
  createdBy: string | null
  createdAt: string
  updatedAt: string
  // Set while the thread is shelved: hidden from Home, page and history kept (hub/lifecycle.ts).
  // `by` is "user" for the viewer's Archive and "hub" for tidying; `tell` is when the agent is
  // still to be told of the user's.
  archived?: { at: string; reason: string; by?: "user" | "hub"; tell?: string }
  // Set while the user has put it off (hub/shelf.ts). `open` names the questions open then.
  // Without `until` it waits for the agent's reply, not for a time.
  snoozed?: { at: string; until?: string; open: string[] }
  // Why it is on Home again, until the user opens the page.
  back?: { at: string; from: "snooze" | "archive"; why: "question" | "time" | "agent" | "reply" }
  // The id of the request that started it ("Start a thread" on Home), when there was one.
  request?: string
}

// Reached when `reached` is set, under way when `started` is, else ahead. The server sets both
// times. `added` marks one that joined the list after it was first written.
export type Milestone = { text: string; started?: string; reached?: string; added?: true }

// The session currently working on a thread. Every hub call that names the thread renews
// it; while `until` is in the future, responses route to this session, not to the owner.
export type Holder = { session: string; until: string }

// `since` is when this block was put on the page; responses before it belong to an earlier block
// that had the same id. `changed` is the last time its content changed.
// `version` rises on every content change (epoch milliseconds, strictly increasing per block); the
// viewer compares it with the version it last saw. `createdAt` and `updatedAt` are its timestamps.
export type BlockRef = {
  id: string
  kind: string
  since?: string
  changed?: string
  createdAt: string
  updatedAt: string
  version: number
  // The page revision of the block's last change.
  revision?: number
  // When this block became a WorkInProgress. Kept when the result replaces it.
  started?: string
}

export type Notification = { type: "notification"; id: string; at: string; text: string }

// Resolves the comments on one block, or on every block when `block` is null. The user
// resolves (or reopens) one comment at a time: `comment` names it and `by` is "user".
export type Resolution = {
  type: "resolve"
  id: string
  at: string
  block: string | null
  comment?: string
  reopen?: boolean
  by?: "user"
}

// The agent's answer inside one comment.
export type CommentAnswer = {
  type: "comment-reply"
  id: string
  at: string
  block: string
  comment: string
  text: string
}

// One item of a batch, as the viewer sends it. Each kind is validated against the page.
export type BatchItem =
  // `fingerprint` is the version of the Ask the user answered, as the page showed it. The hub rejects
  // the item when the Ask has changed since (see hub/batch.ts).
  | {
      kind: "answer"
      block: string
      question?: string
      choice: string[]
      // The user chose not to answer: no choice, text or picture goes with it.
      skipped?: boolean
      text?: string
      // Hub asset names of pictures sent with the answer (see shared/images.ts).
      images?: string[]
      fingerprint?: string
    }
  | { kind: "done"; block: string; fingerprint?: string }
  // What the user decided on a <Message>. `edit` is their changed text (approve and sent only);
  // `text` is the note that goes with a rejection.
  | {
      kind: "message"
      block: string
      decision: MessageDecision
      edit?: MessageContent
      text?: string
      fingerprint?: string
    }
  // A proposed step left out of the plan. Including it again is only a draft being dropped.
  | { kind: "leave"; block: string; step: string }
  | {
      kind: "comment"
      block: string
      quote?: string
      anchor?: string
      text?: string
      images?: string[]
      // The comment this one replies to: the id of its first message.
      replyTo?: string
    }
  | { kind: "reply"; text?: string; images?: string[] }

export const MESSAGE_DECISIONS = ["approve", "reject", "skip", "sent"] as const
// "sent" is the user saying they sent it themselves.
export type MessageDecision = (typeof MESSAGE_DECISIONS)[number]

// The words and recipient of a message: what an approval covers, with its type and app.
export type MessageContent = { to: string; subject?: string; body: string }

export type MessageSpec = MessageContent & {
  channel: "email" | "chat"
  app?: string
  link?: string
  send: "agent" | "user"
  // Written by the agent: when it sent it, or why it could not.
  sent?: string
  failed?: string
}

//   waiting  no decision yet            changed  approved once, but the draft is another now
//   approved with the agent             failed   the agent could not send it: it is the user's
//   rejected, skipped                   sent     by the agent, or by the user
export type MessageStatus =
  | "waiting"
  | "changed"
  | "approved"
  | "failed"
  | "rejected"
  | "skipped"
  | "sent"

export type MessageState = {
  status: MessageStatus
  // The decided text (the user's edits included), or the draft when there is no decision.
  content: MessageContent
  edited: boolean
  // When the user decided, or when the agent says it sent.
  at?: string
  by?: "agent" | "user"
  note?: string
  // For "changed": what was approved before.
  previous?: MessageContent
}

// A stored item. Every item of one submission carries the same batch id.
export type Response = {
  type: "response"
  id: string
  at: string
  thread: string
  batch: string
  block: string | null
  kind: BatchItem["kind"]
  // Sent to a finished thread, which this reply reopened.
  reopened?: boolean
  question?: string
  // The step id of a "leave" item.
  step?: string
  choice?: string[]
  // Set on an answer the user skipped, so it reads apart from a question still unanswered.
  skipped?: boolean
  text?: string
  // A decision on a message. `message` is exactly what was approved (send that, nothing else);
  // `approved` is its fingerprint; `current` (set on read) is false once the draft has changed.
  decision?: MessageDecision
  message?: MessageSpec
  approved?: string
  edited?: boolean
  current?: boolean
  // Pictures the user attached, as asset names in this thread: read one with get_asset.
  images?: string[]
  quote?: string
  // Where in the block the comment sits: a code or diff line (see shared/anchor.ts).
  anchor?: string
  // For a comment that is a reply: the id of the comment it replies to.
  replyTo?: string
  // For an answer or done: the fingerprint of the Ask (or ActionRequired) it answered. An answer
  // counts only while the Ask still has this fingerprint (see hub/fingerprint.ts).
  // A comment on an attached file: its path and the lines it is on.
  file?: string
  lines?: string
  fingerprint?: string
  // Kept on a send's copy once the hub settled the question: it has left the page.
  shown?: { question: string; labels: string[] }
}

// "undelivered": the owning session could not be woken; the items are stored and shown as such.
export type BatchState = "held" | "sent" | "undelivered" | "undone"

// A submitted batch. Items land at once; the owning session is woken once, after the hold.
// `responses` is the batch's events, written here before they reach the event log, so a crash
// between the two is repaired on the next start.
export type Batch = {
  id: string
  thread: string
  // The batch number within its thread, from 1. It is the cursor of the `answers` event.
  seq: number
  at: string
  holdUntil: string
  state: BatchState
  items: number
  prompt: string
  wake: { delivered: boolean; reason?: string; via?: "event" | "wake" | "pickup" } | null
  responses: Response[]
  // When the session was woken; the turn passes to the agent from here.
  sentAt?: string
  // When the agent first wrote to the page after the wake. Set once, on a sent batch only.
  ackedAt?: string
  // The subscription the batch was routed to: a session id, or "" for a subscription with none.
  // Set once, when the hold ends and a listener is found; it stays until the batch is picked up.
  listener?: string
  // When the agent read the batch with get_responses.
  pickedAt?: string
  // A hash of the items as the viewer sent them. A repeat POST with the same id must match it.
  digest?: string
  // Set on a nudge: a record of the user asking the agent for an update, not a send. It has no
  // items, never counts as a send or hands over the turn, and rides the same routing and wake.
  nudge?: { idleMinutes: number; auto?: true }
}

// A thread that has gone quiet while the agent owns the turn: `since` is when the agent last
// wrote (or when it was handed the user's send), `minutes` how long ago that was when read.
export type Stale = { since: string; minutes: number }

export type Stopped = { why: "ended" | "quiet"; at: string }

// The user's last nudge of a thread, and what became of it. `retryAt` is when the user may
// nudge again; null after a failed one, which may be retried at once.
export type NudgeState = "delivered" | "no_listener" | "failed"
export type NudgeView = {
  // Set when the hub nudged, not the user.
  auto?: true
  id: string
  at: string
  state: NudgeState
  idleMinutes: number
  reason: string | null
  retryAt: string | null
}

// Whose turn a thread is. Derived by the hub (see hub/turn.ts); `since` is when it moved.
export type Turn = { turn: "you" | "agent"; since: string | null }

export type StateChange = {
  type: "state"
  id: string
  at: string
  state: ThreadState
  summary?: string
}

export type HubEvent = Notification | Response | StateChange | Resolution | CommentAnswer

// A parsed MDX/Markdown node, serialised without positions. Only the fields the viewer reads.
export type TreeNode = {
  type: string
  value?: string
  name?: string | null
  attributes?: { name: string; value: string | null }[]
  children?: TreeNode[]
  [key: string]: unknown
}

export type Option = { id: string; label: string; recommended: boolean }

export type AskSpec = {
  question: string
  multi: boolean
  // Deprecated no-op: every Ask takes a typed answer. Kept so existing MDX still parses.
  allowText: boolean
  options: Option[]
}

// One Ask inside an Asks group; `id` is the question id, unique within its block.
export type GroupedAsk = AskSpec & { id: string }

export type Interactive =
  | ({ type: "ask" } & AskSpec)
  | { type: "asks"; title: string; asks: GroupedAsk[] }
  | { type: "action"; label: string; body: string }
  | ({ type: "message" } & MessageSpec)

// One line of a <Steps> plan. `id` comes from the line's content, so it survives reordering.
export type StepSpec = { id: string; text: string; who?: string; when?: string }

// The answered state of one question in an Asks group.
// `fingerprint` is the Ask's current fingerprint: the version a card or draft answers.
export type QuestionState = {
  id: string
  answered: boolean
  chosen: string[]
  skipped?: boolean
  text?: string
  fingerprint: string
}

// The key an answer is filed under in the viewer's drafts: a block's single Ask, or one question.
export function answerKey(block: string, question?: string | null): string {
  return question ? `${block}/${question}` : block
}

// The key a stored answer is filed under: its block, its question (if any) and the fingerprint of
// the Ask it answered. A changed Ask has a new fingerprint, so its old answer no longer matches and
// the question is open again.
export function storedAnswerKey(block: string, question: string | null | undefined, fp: string) {
  return `${answerKey(block, question)}#${fp}`
}

// A comment on a block: current, outdated (the block changed after it) or resolved.
export type CommentStatus = "current" | "outdated" | "resolved"
export type CommentMessage = {
  id: string
  at: string
  by: "user" | "agent"
  text: string
  images?: string[]
}
export type Comment = {
  // In time order, after the first comment.
  replies?: CommentMessage[]
  id: string
  at: string
  text: string
  images?: string[]
  quote?: string
  anchor?: string
  status: CommentStatus
}

export type BlockView = {
  id: string
  kind: string
  tree: TreeNode
  interactive: Interactive | null
  answered: boolean
  chosen: string[]
  // The user skipped the single Ask (a group says so per question).
  skipped?: boolean
  // The free text the user wrote with the last answer, when they wrote any.
  text?: string
  questions?: QuestionState[]
  // The current fingerprint of the block's Ask or ActionRequired (a group has one per question).
  fingerprint?: string
  // Set on a WorkInProgress: when it started, and its rough length ("30 min").
  work?: { started: string; expect?: string }
  // Set on a <Message>.
  message?: MessageState
  // The steps of a <Steps> block; `out` is set once the user has left the step out.
  steps?: (StepSpec & { out: boolean })[]
  changed: string | null
  comments: Comment[]
  version: number
  createdAt: string
  updatedAt: string
}

// An earlier version of the page, kept read-only. A reset archives every block; a removal archives
// the one block. Comments go with the blocks they were on.
export type ArchiveReason = "reset" | "removed" | "settled"
export type ArchivedComment = {
  id: string
  at: string
  text: string
  quote?: string
  anchor?: string
  images?: string[]
  replies?: CommentMessage[]
}
export type ArchivedBlock = { id: string; kind: string; mdx: string; comments: ArchivedComment[] }
export type Archive = { id: string; at: string; reason: ArchiveReason; blocks: ArchivedBlock[] }
export type ArchiveSummary = { id: string; at: string; reason: ArchiveReason; blocks: number }

// The intrinsic size of each stored picture a page names, by asset name.
export type PictureSizes = Record<string, { width: number; height: number }>

export type ArchiveView = {
  // Absent on a hub from before it sent them.
  sizes?: PictureSizes
  thread: Thread
  archive: ArchiveSummary
  blocks: { block: BlockView; comments: ArchivedComment[] }[]
}

export type ThreadView = {
  thread: Thread
  turn: Turn
  blocks: BlockView[]
  events: HubEvent[]
  notes: Notification[]
  changes: PageChanges
  archives: ArchiveSummary[]
  // Batches whose wake failed; their items are on the page, marked as not delivered.
  undelivered: string[]
  // The Sent card's sends: every one the agent has not written after, and the newest one it has.
  sends: SentSend[]
  holder: Holder | null
  stale: Stale | null
  // Set when the page shows work that may have stopped: its session ended, or it has gone quiet.
  stopped: Stopped | null
  // Every nudge, oldest first: the Updates feed lists them.
  nudges: NudgeView[]
  // Attached files; absent on a hub that has none of them (hosted, for now).
  files?: FileEntry[]
}

// One send as the Sent card shows it. `holdUntil` is set while the send is held (Undo is open).
// `ackedAt` is set once the agent has written to the page after the wake.
export type SentSend = {
  id: string
  at: string
  state: BatchState
  holdUntil: string | null
  sentAt: string | null
  ackedAt: string | null
  // Not delivered because no agent is subscribed to the thread: the batch waits for one.
  noListener: boolean
  // Delivered to a subscription, and no agent has read it in 5 minutes. Retry sends it again.
  unread?: boolean
  // What is left, in ms, before it counts as unread.
  unreadIn?: number
  items: Response[]
  // Set by a client only: the ring has run out and the hub never answered the send.
  unsent?: boolean
}

// A thread's pending sends, as Home shows them. Null when nothing is waiting on the agent.
export type SentSummary = {
  phase: "hold" | "waiting" | "failed"
  items: number
  since: string
  // As on SentSend. `unread` only when no send failed to be delivered.
  unread?: boolean
  unreadIn?: number
}

export type HomeEntry = {
  thread: Thread
  turn: Turn
  needsYou: number
  latestNote: Notification | null
  // The first question or action the user still owes on the page: Home's next-thread prompt.
  question: string | null
  // What changed since the user last read the page.
  changes: ReadCounts
  sent: SentSummary | null
  stale: Stale | null
  nudge: NudgeView | null
}

// A main chat (root session) that owns threads, as Home filters them. `title` and `directory`
// come from OpenCode; when it cannot be reached, `title` is a short id and `directory` is empty.
export type SessionSummary = {
  id: string
  title: string
  directory: string
  threadCount: number
  needsYouCount: number
}

// A session the hub has met, as the To picker lists it. `status` is what the local OpenCode server
// says: online (it knows the session), gone (it does not) or unknown (it could not be asked).
export type SessionStatus = "online" | "gone" | "unknown"
export type KnownSession = {
  id: string
  title: string
  directory: string
  // The last folder name of `directory`: the group the picker files the session under.
  project: string
  // The last time the session called the hub; null when the hub never saw a call.
  lastSeen: string | null
  status: SessionStatus
  threads: number
}
// The session a page belongs to (its owner's main chat). Null in PageResponse when it has none.
export type PageSession = Pick<KnownSession, "id" | "title" | "project" | "status">
export type PageResponse = ThreadView & {
  session: PageSession | null
  // Absent on a hub from before it sent them.
  sizes?: PictureSizes
}

export type SessionsResponse = { sessions: KnownSession[]; lastUsed: string | null }

// A "start a thread" request: held (undo is open), waiting (delivered, no thread yet),
// undelivered (the session could not be woken) or started (the thread carries its id).
export type RequestState = "held" | "waiting" | "undelivered" | "started" | "undone"
export type RequestView = {
  id: string
  at: string
  state: RequestState
  holdUntil: string
  to: string
  toTitle: string
  toStatus: SessionStatus
  subject: string
  text: string
  // Pictures attached to the request, as upload names (served at /api/uploads/<name>).
  images: string[]
  sentAt: string | null
  reason: string | null
  // Set by a client only: the hub never answered the message.
  unsent?: boolean
}

export type HomeResponse = {
  home: HomeEntry[]
  sessions: SessionSummary[]
  requests: RequestView[]
  // Snoozed and archived threads: listed apart, and counted nowhere else.
  away?: HomeEntry[]
}

// Whether a thread needs the user: its display status is blocked or waiting on you (status.ts).
export function needsYou(entry: HomeEntry): boolean {
  const kind = displayStatus(entry.thread.state, entry.turn).kind
  return kind === "blocked" || kind === "needs"
}

// The fingerprint of the Ask a block answers, or of one question of its group; undefined when the
// block has nothing to answer. The viewer sends it back with the answer they gave.
export function fingerprintOf(block: BlockView, question?: string): string | undefined {
  if (block.interactive?.type === "asks") {
    return question === undefined
      ? undefined
      : block.questions?.find((q) => q.id === question)?.fingerprint
  }
  return block.fingerprint
}
