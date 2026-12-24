// A block as the viewer shows it, from its MDX and the events that count for it. Pure: each hub
// reads the two from its own storage.
import {
  type BlockRef,
  type BlockView,
  type Comment,
  type CommentAnswer,
  type CommentMessage,
  type CommentStatus,
  type GroupedAsk,
  type HubEvent,
  type Interactive,
  type Notification,
  type QuestionState,
  type Resolution,
  type Response,
  storedAnswerKey,
  type TreeNode,
} from "@threadwrangler/contract"
import { askFingerprint, currentFingerprint } from "./fingerprint.ts"
import { describeBlock } from "./mdx.ts"
import {
  decisionKey,
  decisionKeys,
  decisionsOn,
  messageFingerprint,
  messageState,
} from "./message.ts"

// `live` is liveEvents(blocks, events), worked out once for a whole page.
export function blockView(
  ref: BlockRef,
  mdx: string,
  live: HubEvent[],
  events: HubEvent[],
): BlockView {
  const block = ref.id
  const described = describeBlock(block, mdx, { internal: true })
  const answers = matchingAnswers(
    live.filter((e): e is Response => e.type === "response" && isAnswer(e)),
    block,
    described.interactive,
  )
  const single = answers.filter((e) => e.question === undefined)
  const questions =
    described.interactive?.type === "asks"
      ? questionStates(described.interactive.asks, answers)
      : undefined
  const left = new Set(
    live
      .filter((e): e is Response => e.type === "response" && e.kind === "leave")
      .filter((e) => e.block === block)
      .map((e) => e.step),
  )
  const steps = described.steps.map((step) => ({ ...step, out: left.has(step.id) }))
  const fingerprint = currentFingerprint(described.interactive)
  const message =
    described.interactive?.type === "message"
      ? messageState(described.interactive, decisionsOn(live, block))
      : undefined
  return {
    id: block,
    kind: ref.kind,
    tree: described.tree,
    interactive: described.interactive,
    ...(steps.length > 0 ? { steps } : {}),
    ...(ref.kind === "WorkInProgress" && ref.started
      ? { work: { started: ref.started, ...expectOf(described.tree) } }
      : {}),
    ...(message ? { message } : {}),
    answered: message
      ? pendingOf(block, described.interactive, answerKeys(live)) === 0
      : questions
        ? questions.every((q) => q.answered)
        : single.length > 0,
    chosen: single.at(-1)?.choice ?? [],
    ...(single.at(-1)?.skipped ? { skipped: true } : {}),
    ...(single.at(-1)?.text ? { text: single.at(-1)?.text } : {}),
    ...(questions ? { questions } : {}),
    ...(fingerprint ? { fingerprint } : {}),
    changed: ref.changed ?? null,
    version: ref.version,
    createdAt: ref.createdAt,
    updatedAt: ref.updatedAt,
    comments: commentsOf(ref, events),
  }
}

// The rough length a WorkInProgress tree declares.
export function expectOf(tree: TreeNode): { expect?: string } {
  const node = tree.children?.find((c) => c.name === "WorkInProgress")
  const expect = node?.attributes?.find((a) => a.name === "expect")?.value
  return expect ? { expect } : {}
}

// The events that count for the page as it is now. A response to a block counts only from the time
// that block was put on the page, so an earlier block with the same id cannot answer for a new one.
export function liveEvents(blocks: BlockRef[], events: HubEvent[]): HubEvent[] {
  const since = new Map(blocks.map((b) => [b.id, b.since ?? ""]))
  return events.filter(
    (e) =>
      e.type !== "response" ||
      e.block === null ||
      (since.has(e.block) && e.at >= (since.get(e.block) ?? "")),
  )
}

// The comments written on this instance of a block.
export function instanceComments(ref: BlockRef, events: HubEvent[]): Response[] {
  return events.filter(
    (e): e is Response =>
      e.type === "response" &&
      e.kind === "comment" &&
      e.block === ref.id &&
      e.at >= (ref.since ?? ""),
  )
}

// A comment is its first comment and what was said after it. It is resolved while the newest resolve
// that covers it stands: a reopen, or a reply of the user's after it, opens it again. Otherwise it
// is outdated when its block changed after everything said in it.
export function commentsOf(ref: BlockRef, events: HubEvent[]): Comment[] {
  const resolves = events.filter(
    (e): e is Resolution => e.type === "resolve" && (e.block === null || e.block === ref.id),
  )
  const comments = instanceComments(ref, events)
  const answers = events.filter(
    (e): e is CommentAnswer => e.type === "comment-reply" && e.block === ref.id,
  )
  return comments
    .filter((c) => !c.replyTo)
    .map((c) => {
      const replies: CommentMessage[] = [
        ...comments.filter((r) => r.replyTo === c.id).map((r) => messageOf(r, "user")),
        ...answers.filter((r) => r.comment === c.id).map((r) => messageOf(r, "agent")),
      ].sort((a, b) => a.id.localeCompare(b.id))
      const said = replies.filter((r) => r.by === "user").at(-1)?.id ?? c.id
      const resolve = resolves
        .filter((r) => r.id > c.id && (!r.comment || r.comment === c.id))
        .at(-1)
      const resolved = resolve !== undefined && !resolve.reopen && resolve.id > said
      const last = replies.at(-1)?.at ?? c.at
      const status: CommentStatus = resolved
        ? "resolved"
        : ref.changed && last < ref.changed
          ? "outdated"
          : "current"
      return {
        id: c.id,
        at: c.at,
        text: c.text ?? "",
        ...(c.images?.length ? { images: c.images } : {}),
        ...(c.quote ? { quote: c.quote } : {}),
        ...(c.anchor ? { anchor: c.anchor } : {}),
        ...(replies.length ? { replies } : {}),
        status,
      }
    })
}

function messageOf(
  from: { id: string; at: string; text?: string; images?: string[] },
  by: CommentMessage["by"],
): CommentMessage {
  const images = from.images?.length ? { images: from.images } : {}
  return { id: from.id, at: from.at, by, text: from.text ?? "", ...images }
}

// Progress notes, newest first. Events are appended in order, so reversing keeps time order.
export function notesOf(events: HubEvent[]): Notification[] {
  return events.filter((e): e is Notification => e.type === "notification").reverse()
}

export function isAnswer(event: Response): boolean {
  return event.kind === "answer" || event.kind === "done"
}

// The keys of the answers on the page (see answerKey). An answer with no fingerprint cannot be
// matched to an Ask, so it counts for nothing.
export function answerKeys(events: HubEvent[]): Set<string> {
  const responses = events.filter((e): e is Response => e.type === "response" && e.block !== null)
  return new Set([
    ...responses
      .filter(isAnswer)
      .map((e) => storedAnswerKey(e.block as string, e.question, e.fingerprint ?? "")),
    ...responses.filter((e) => e.kind === "message").flatMap(decisionKeys),
  ])
}

// The answers that still match the Ask on the page. An answer to an earlier version of an Ask
// (different question text, options or labels) does not count, so the question is open again.
export function matchingAnswers(
  answers: Response[],
  block: string,
  interactive: Interactive | null,
): Response[] {
  return answers.filter(
    (e) =>
      e.block === block &&
      e.fingerprint !== undefined &&
      e.fingerprint === currentFingerprint(interactive, e.question),
  )
}

// The "block/step" keys of the steps the user has left out, as the batch check reads them.
export function leftKeys(events: HubEvent[]): Set<string> {
  return new Set(
    events
      .filter((e): e is Response => e.type === "response" && e.kind === "leave")
      .map((e) => `${e.block}/${e.step}`),
  )
}

export function pendingOf(
  block: string,
  interactive: Interactive | null,
  answered: Set<string>,
): number {
  if (!interactive) return 0
  if (interactive.type === "asks") {
    return interactive.asks.filter((a) => !answered.has(answerKeyNow(block, a.id, interactive)))
      .length
  }
  if (interactive.type === "message") {
    if (interactive.sent) return 0
    const key = decisionKey(block, interactive, messageFingerprint(interactive))
    return answered.has(key) ? 0 : 1
  }
  return answered.has(answerKeyNow(block, undefined, interactive)) ? 0 : 1
}

// The key an answer must be filed under to count for this Ask today.
export function answerKeyNow(
  block: string,
  question: string | undefined,
  interactive: Interactive,
): string {
  return storedAnswerKey(block, question, currentFingerprint(interactive, question) ?? "")
}

// The last answer to each question of a group, in the order the group declares them.
function questionStates(asks: GroupedAsk[], answers: Response[]): QuestionState[] {
  return asks.map((ask) => {
    const last = answers.filter((e) => e.question === ask.id).at(-1)
    return {
      id: ask.id,
      answered: last !== undefined,
      chosen: last?.choice ?? [],
      ...(last?.skipped ? { skipped: true } : {}),
      ...(last?.text ? { text: last.text } : {}),
      fingerprint: askFingerprint(ask),
    }
  })
}
