// What drafts add up to, and how a send takes them away and puts them back. A draft has two
// halves that may live apart: the page's (answers, ticks, comments) and the reply's (text and
// pictures). All pure, so one owner or two build the same batch.
import type { BatchItem } from "@threadwrangler/contract"
import type { AnswerDraft, Counts, Stored } from "./draft-shapes.ts"

export const EMPTY_DRAFTS: Stored = {
  answers: {},
  messages: {},
  done: [],
  left: [],
  comments: [],
  compose: null,
  reply: "",
  replyImages: [],
  seen: {},
}

export type PagePart = Pick<Stored, "answers" | "messages" | "done" | "left" | "comments" | "seen">
export type ReplyPart = Pick<Stored, "reply" | "replyImages">
export type Part = Partial<PagePart & ReplyPart>

export const pagePart = ({ answers, messages, done, left, comments, seen }: Stored): PagePart =>
  copy({ answers, messages, done, left, comments, seen })
export const replyPart = ({ reply, replyImages }: Stored): ReplyPart => copy({ reply, replyImages })

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// Whether an answer draft holds anything to send: a choice, text, a picture or a skip.
export const written = (a: AnswerDraft) =>
  !!a.skipped || a.choice.length > 0 || !!a.text.trim() || !!a.images?.length

export function countsOf(s: Stored): Counts {
  const decided = (d: string) => Object.values(s.messages).filter((m) => m.decision === d).length
  return {
    approvals: decided("approve"),
    rejections: decided("reject"),
    skips: decided("skip"),
    marked: decided("sent"),
    answers: Object.values(s.answers).filter(written).length,
    done: s.done.length,
    left: s.left.length,
    comments: s.comments.length,
    reply: s.reply.trim() !== "" || s.replyImages.length > 0,
  }
}

// The batch: answers, ticks, comments, then the reply. Order is the order the server reads.
export function batchItems(s: Stored): BatchItem[] {
  const out: BatchItem[] = []
  for (const [key, a] of Object.entries(s.answers)) {
    if (!written(a)) continue
    // A block id has no "/", so a key with one names a question of an Asks group.
    const [block, question] = key.split("/")
    const item: BatchItem = { kind: "answer", block: block ?? key, choice: a.choice }
    if (question) item.question = question
    if (a.skipped) item.skipped = true
    if (a.text.trim()) item.text = a.text.trim()
    if (a.images?.length) item.images = a.images
    const fingerprint = s.seen[key]
    if (fingerprint) item.fingerprint = fingerprint
    out.push(item)
  }
  for (const [block, m] of Object.entries(s.messages)) {
    if (!m.decision) continue
    const fingerprint = s.seen[block]
    const sends = m.decision === "approve" || m.decision === "sent"
    out.push({
      kind: "message",
      block,
      decision: m.decision,
      ...(sends && m.edit ? { edit: m.edit } : {}),
      ...(m.decision === "reject" && m.note?.trim() ? { text: m.note.trim() } : {}),
      ...(fingerprint ? { fingerprint } : {}),
    })
  }
  for (const block of s.done) {
    const fingerprint = s.seen[block]
    out.push(fingerprint ? { kind: "done", block, fingerprint } : { kind: "done", block })
  }
  for (const key of s.left) {
    const [block, step] = key.split("/")
    if (block && step) out.push({ kind: "leave", block, step })
  }
  for (const c of s.comments) {
    out.push({
      kind: "comment",
      block: c.block,
      ...(c.quote ? { quote: c.quote } : {}),
      ...(c.anchor ? { anchor: c.anchor } : {}),
      ...(c.replyTo ? { replyTo: c.replyTo } : {}),
      ...(c.text ? { text: c.text } : {}),
      ...(c.images?.length ? { images: c.images } : {}),
    })
  }
  if (s.reply.trim() || s.replyImages.length > 0) {
    out.push({
      kind: "reply",
      ...(s.reply.trim() ? { text: s.reply.trim() } : {}),
      ...(s.replyImages.length > 0 ? { images: s.replyImages } : {}),
    })
  }
  return out
}

// The recorded versions of the drafts that are still held.
export function keepSeen(
  seen: Record<string, string>,
  answers: Record<string, AnswerDraft>,
  done: string[],
  messages: Record<string, unknown> = {},
): Record<string, string> {
  const held = new Set([...Object.keys(answers), ...done, ...Object.keys(messages)])
  return Object.fromEntries(Object.entries(seen).filter(([key]) => held.has(key)))
}

// After a send: only what is still exactly as it was sent leaves. What was added or changed since
// stays.
export function withoutSent(s: Stored, sent: Part): Stored {
  const unchanged = (key: string) => s.seen[key] === sent.seen?.[key]
  const answers = Object.fromEntries(
    Object.entries(s.answers).filter(
      ([key, a]) => !(same(a, sent.answers?.[key]) && unchanged(key)),
    ),
  )
  const done = s.done.filter((b) => !(sent.done?.includes(b) && unchanged(b)))
  const gone = sent.comments ?? []
  const messages = Object.fromEntries(
    Object.entries(s.messages).filter(
      // What was only being edited was not sent, so it stays.
      ([key, m]) => !(m.decision && same(m, sent.messages?.[key]) && unchanged(key)),
    ),
  )
  const replied = sent.reply !== undefined && s.reply === sent.reply
  return {
    ...s,
    answers,
    done,
    left: s.left.filter((key) => !sent.left?.includes(key)),
    comments: s.comments.filter((c) => !gone.some((other) => same(c, other))),
    messages,
    seen: keepSeen(s.seen, answers, done, messages),
    reply: replied ? "" : s.reply,
    replyImages: s.replyImages.filter((name) => !sent.replyImages?.includes(name)),
  }
}

// Undo and a rejected send: what was sent comes back. Nothing newer is overwritten, and text typed
// since follows the text that was sent.
export function withRestored(s: Stored, sent: Part): Stored {
  const union = (a: string[], b: string[] = []) => [...new Set([...b, ...a])]
  const answers = { ...sent.answers, ...s.answers }
  const messages = { ...sent.messages, ...s.messages }
  const done = union(s.done, sent.done)
  const have = new Set(s.comments.map((c) => c.id))
  const back = (sent.comments ?? []).filter((c) => !have.has(c.id))
  const old = sent.reply ?? ""
  const reply = !old || s.reply.startsWith(old) ? s.reply : s.reply ? `${old}\n${s.reply}` : old
  return {
    ...s,
    answers,
    done,
    left: union(s.left, sent.left),
    comments: [...back, ...s.comments].sort((a, b) => a.at.localeCompare(b.at)),
    messages,
    seen: keepSeen({ ...sent.seen, ...s.seen }, answers, done, messages),
    reply,
    replyImages: union(s.replyImages, sent.replyImages),
  }
}
