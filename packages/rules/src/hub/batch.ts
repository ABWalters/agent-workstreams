// Checks one batch of items against the page before anything is stored, so a batch lands whole or
// not at all. Pure: the hub passes in how to look up a block and whether it is already answered.

import {
  type AskSpec,
  anchorLabel,
  type BatchItem,
  type Interactive,
  imageList,
  imagesNote,
  isFileId,
  MESSAGE_DECISIONS,
  type MessageSpec,
  type StepSpec,
  storedAnswerKey,
  validAnchor,
} from "@threadwrangler/contract"
import { actionFingerprint, askFingerprint } from "@threadwrangler/pages/fingerprint"
import { decisionKey, decisionKeys, messageFingerprint } from "@threadwrangler/pages/message"
import { contentOf, contentProblem, sameContent } from "@threadwrangler/pages/message-text"
import { BatchError } from "../errors.ts"

export const MAX_TEXT = 4000

// What the page holds for one block: its interactive part and its <Steps> lines.
// `comments` holds the ids of the comments on the block.
export type BlockShape = {
  interactive: Interactive | null
  steps: StepSpec[]
  comments?: ReadonlySet<string>
}
export type BlockLookup = (block: string) => BlockShape | undefined
// Where a comment on an attached file lands. Throws when the file takes none.
export type FileLookup = (file: string, anchor?: string) => { file: string; lines?: string }

// `fingerprint` is set on an answer, done or message: the version it was made on.
export type CheckedItem = BatchItem & {
  line: string
  fingerprint?: string
  message?: MessageSpec
  approved?: string
  edited?: boolean
  file?: string
  lines?: string
}

// `answered` holds the answer keys already stored on the page (see answerKey); `left` holds the
// "block/step" keys of steps already left out.
export function checkBatch(
  raw: unknown,
  lookup: BlockLookup,
  answered: ReadonlySet<string>,
  left: ReadonlySet<string> = new Set(),
  files?: FileLookup,
): CheckedItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new BatchError([{ index: -1, error: "items must be a non-empty array" }])
  }
  const errors: { index: number; error: string }[] = []
  const seen = new Set(answered)
  const leftSeen = new Set(left)
  const checked: CheckedItem[] = []
  raw.forEach((item, index) => {
    try {
      const value = checkItem(item, lookup, seen, leftSeen, files)
      if (value.kind === "answer")
        seen.add(storedAnswerKey(value.block, value.question, value.fingerprint ?? ""))
      if (value.kind === "done")
        seen.add(storedAnswerKey(value.block, undefined, value.fingerprint ?? ""))
      if (value.kind === "message") {
        for (const key of decisionKeys(value)) seen.add(key)
      }
      if (value.kind === "leave") leftSeen.add(`${value.block}/${value.step}`)
      checked.push(value)
    } catch (error) {
      errors.push({ index, error: (error as Error).message })
    }
  })
  if (errors.length > 0) throw new BatchError(errors)
  return checked
}

function checkItem(
  raw: unknown,
  lookup: BlockLookup,
  seen: ReadonlySet<string>,
  left: ReadonlySet<string>,
  files?: FileLookup,
): CheckedItem {
  const item = record(raw)
  const text = optionalText(item.text)
  const images = imageList(item.images)
  const note = imagesNote(images)
  const withImages = images.length > 0 ? { images } : {}
  switch (item.kind) {
    case "reply": {
      if (!text && images.length === 0) throw new Error("a reply needs text or an image")
      return { kind: "reply", text, ...withImages, line: `Reply: ${text ?? "(image)"}${note}` }
    }
    case "comment": {
      const block = blockName(item.block)
      requireBlock(block, lookup)
      if (!text && images.length === 0) throw new Error("a comment needs text or an image")
      const quote = optionalText(item.quote)
      const anchor = optionalText(item.anchor)
      if (anchor && !validAnchor(anchor)) throw new Error(`"${anchor}" is not a comment anchor`)
      const replyTo = optionalText(item.replyTo)
      if (replyTo && !lookup(block)?.comments?.has(replyTo)) {
        throw new Error(`block "${block}" has no comment "${replyTo}"`)
      }
      const quoted = quote ? ` quoting "${quote}"` : ""
      const where = anchor ? ` at ${anchorLabel(anchor)}` : ""
      const on = files && isFileId(block) ? files(block, anchor) : undefined
      const place = on
        ? `file "${on.file}"${on.lines ? ` lines ${on.lines}` : ""}`
        : `block "${block}"`
      return {
        ...on,
        kind: "comment",
        block,
        quote,
        ...(anchor ? { anchor } : {}),
        text,
        ...withImages,
        ...(replyTo ? { replyTo } : {}),
        line: replyTo
          ? `Reply to comment ${replyTo} on ${place}: ${text ?? "(image)"}${note}`
          : `Comment on ${place}${where}${quoted}: ${text ?? "(image)"}${note}`,
      }
    }
    case "done": {
      const block = blockName(item.block)
      const { interactive } = requireBlock(block, lookup)
      if (interactive?.type !== "action") throw new Error(`block "${block}" has no ActionRequired`)
      const fingerprint = actionFingerprint(interactive.label, interactive.body)
      seenVersion(item.fingerprint, block, fingerprint)
      if (seen.has(storedAnswerKey(block, undefined, fingerprint))) {
        throw new Error(`block "${block}" is already answered`)
      }
      return {
        kind: "done",
        block,
        fingerprint,
        line: `Done: block "${block}" (${interactive.label}).`,
      }
    }
    case "message":
      return checkDecision(item, lookup, seen)
    case "answer": {
      const block = blockName(item.block)
      const { interactive } = requireBlock(block, lookup)
      const { question, ask } = askFor(block, interactive, item.question)
      const fingerprint = askFingerprint(ask)
      seenVersion(item.fingerprint, block, fingerprint)
      if (seen.has(storedAnswerKey(block, question, fingerprint))) {
        const which = question ? `question "${question}" of block "${block}"` : `block "${block}"`
        throw new Error(`${which} is already answered`)
      }
      const choice = stringList(item.choice)
      const where = question ? `block "${block}", question "${question}"` : `block "${block}"`
      const answer = {
        kind: "answer" as const,
        block,
        ...(question ? { question } : {}),
        fingerprint,
      }
      if (item.skipped === true) {
        if (choice.length > 0 || text || images.length > 0) {
          throw new Error("a skipped question takes no choice, text or image")
        }
        const line = `Skipped "${ask.question}" (${where}): the user chose not to answer. Ask again under a new block id, or proceed without it.`
        return { ...answer, choice, skipped: true, line }
      }
      const labels = new Map(ask.options.map((o) => [o.id, o.label]))
      const bad = choice.find((c) => !labels.has(c))
      if (bad) throw new Error(`"${bad}" is not an option of block "${block}"`)
      if (!ask.multi && choice.length > 1) throw new Error("this Ask takes one choice")
      if (choice.length === 0 && !text && images.length === 0) {
        throw new Error("answer with a choice, text or an image")
      }
      const picked = choice.map((c) => labels.get(c) ?? c)
      const parts = [`Answer to "${ask.question}" (${where}): ${picked.join(", ")}`]
      if (text) parts.push(`text: ${text}`)
      if (images.length > 0) parts.push(`images: ${images.join(", ")}`)
      return {
        ...answer,
        choice,
        text,
        ...withImages,
        line: `${parts.join("; ")}`,
      }
    }
    case "leave": {
      const block = blockName(item.block)
      const { steps } = requireBlock(block, lookup)
      const step = blockName(item.step)
      const line = steps.find((s) => s.id === step)
      if (!line)
        throw new Error(`no step "${step}" in block "${block}"; the plan changed, reload the page`)
      if (left.has(`${block}/${step}`)) {
        throw new Error(`step "${step}" of block "${block}" is already left out`)
      }
      return {
        kind: "leave",
        block,
        step,
        line: `Left out of the plan: step "${line.text}" (block "${block}", ${step}).`,
      }
    }
    default:
      throw new Error('kind must be "answer", "done", "message", "leave", "comment" or "reply"')
  }
}

// A decision on a message: made on the draft the user saw, approving exactly the text it carries.
function checkDecision(
  item: Record<string, unknown>,
  lookup: BlockLookup,
  seen: ReadonlySet<string>,
): CheckedItem {
  const block = blockName(item.block)
  const { interactive } = requireBlock(block, lookup)
  if (interactive?.type !== "message") throw new Error(`block "${block}" has no Message`)
  const decision = MESSAGE_DECISIONS.find((d) => d === item.decision)
  if (!decision) throw new Error(`decision must be one of: ${MESSAGE_DECISIONS.join(", ")}`)
  const fingerprint = messageFingerprint(interactive)
  seenVersion(item.fingerprint, block, fingerprint)
  const theirs = interactive.send === "user" || !!interactive.failed
  if (decision === "approve" && theirs) throw new Error("the agent cannot send this message")
  if (decision === "sent" && !theirs) throw new Error("the agent sends this message")
  if (interactive.sent || seen.has(decisionKey(block, interactive, fingerprint))) {
    throw new Error(`block "${block}" is already decided`)
  }
  const text = decision === "reject" ? optionalText(item.text) : undefined
  const edit = item.edit === undefined ? undefined : record(item.edit)
  if (edit && decision !== "approve" && decision !== "sent") {
    throw new Error("only an approved or sent message carries edits")
  }
  const content = edit
    ? {
        to: typeof edit.to === "string" ? edit.to.trim() : "",
        ...(interactive.channel === "email"
          ? { subject: typeof edit.subject === "string" ? edit.subject.trim() : "" }
          : {}),
        body: typeof edit.body === "string" ? edit.body : "",
      }
    : contentOf(interactive)
  const problem = contentProblem(interactive.channel, content)
  if (problem) throw new Error(problem)
  if (interactive.channel === "chat" && content.to !== interactive.to) {
    throw new Error("a chat recipient cannot be edited; reject with a note instead")
  }
  const edited = !sameContent(content, interactive)
  const what = interactive.channel === "email" ? "email" : `${interactive.app} message`
  const line = {
    approve: `Approved${edited ? " with edits" : ""}: the ${what} to ${content.to} (block "${block}"). Send exactly the approved text in get_responses, to exactly that recipient, then set sent= on the block.`,
    reject: `Rejected: the ${what} to ${content.to} (block "${block}"). Do not send it.${text ? ` Note: ${text}` : ""}`,
    skip: `Skipped: the ${what} to ${content.to} (block "${block}"). Do not send it, and no new draft is wanted.`,
    sent: `The user sent the ${what} to ${content.to} themselves (block "${block}")${edited ? ", with edits" : ""}. Do not send it.`,
  }[decision]
  const approved = messageFingerprint(interactive, content)
  const { type: _type, ...spec } = interactive
  return {
    kind: "message",
    block,
    decision,
    fingerprint,
    ...(text ? { text } : {}),
    ...(decision === "approve" || decision === "sent"
      ? { message: { ...spec, ...content }, approved, edited }
      : {}),
    line,
  }
}

// The Ask an answer is for: a block's only Ask, or one named question of an Asks group.
function askFor(
  block: string,
  interactive: Interactive | null,
  raw: unknown,
): { question?: string; ask: AskSpec } {
  if (interactive?.type === "ask") {
    if (raw !== undefined) throw new Error(`block "${block}" has one Ask; leave out question`)
    return { ask: interactive }
  }
  if (interactive?.type === "asks") {
    const ids = interactive.asks.map((a) => a.id).join(", ")
    if (typeof raw !== "string" || raw === "") {
      throw new Error(`block "${block}" has several questions; name one of: ${ids}`)
    }
    const ask = interactive.asks.find((a) => a.id === raw)
    if (!ask) throw new Error(`no question "${raw}" in block "${block}" (one of: ${ids})`)
    return { question: raw, ask }
  }
  throw new Error(`block "${block}" has no Ask`)
}

// An answer or done must name the version the user saw. A different one means the Ask or the
// ActionRequired changed after the user looked at it: the answer is not applied to the new text.
function seenVersion(sent: unknown, block: string, current: string): void {
  if (typeof sent !== "string" || sent === "") {
    throw new Error(`block "${block}" was answered without the version shown; reload the page`)
  }
  if (sent !== current) {
    throw new Error(
      `block "${block}" changed after you answered it; reload the page and answer again`,
    )
  }
}

function requireBlock(block: string, lookup: BlockLookup): BlockShape {
  const shape = lookup(block)
  if (shape === undefined) throw new Error(`no block "${block}" on this page`)
  return shape
}

function record(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("an item must be an object")
  }
  return raw as Record<string, unknown>
}

function blockName(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new Error("needs a block")
  return value
}

function optionalText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== "string") throw new Error("text must be a string")
  const trimmed = value.trim()
  if (trimmed.length > MAX_TEXT) throw new Error(`text is over ${MAX_TEXT} characters`)
  return trimmed || undefined
}

function stringList(value: unknown): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) {
    throw new Error("choice must be a list of option ids")
  }
  return value
}
