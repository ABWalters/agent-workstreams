// The attention navigator's list (C18), derived from one page. Pure: the page passes its blocks, the
// drafts and which blocks were not delivered; the list comes back in page order.
// An item leaves the list once you answer, draft or tick it, so the list ticks off live.
import { answerKey, type BlockView, type HubEvent, type TreeNode } from "@threadwrangler/contract"
import { written } from "./draft-batch.ts"
import type { Stored } from "./draft-shapes.ts"

export type AttentionKind = "question" | "action" | "message" | "draft" | "outdated" | "undelivered"

// `question` names the question of an Asks group that the item is about.
export type AttentionItem = {
  key: string
  block: string
  kind: AttentionKind
  label: string
  question?: string
}

export type AttentionInput = {
  blocks: BlockView[]
  drafts: Stored
  // Ids of the blocks whose batch the session never received.
  undelivered: string[]
  // Ids of the blocks whose batch no agent has read.
  unread?: string[]
}

export function attentionItems(input: AttentionInput): AttentionItem[] {
  const undelivered = new Set(input.undelivered)
  const items: AttentionItem[] = []
  for (const block of input.blocks) {
    const add = (kind: AttentionKind, label: string, question?: string) =>
      items.push({
        key: question ? `${block.id}/${question}:${kind}` : `${block.id}:${kind}`,
        block: block.id,
        kind,
        label,
        ...(question ? { question } : {}),
      })
    const drafted = (question?: string) => hasAnswerDraft(input.drafts, block.id, question)
    const interactive = block.interactive

    if (interactive?.type === "ask" && !block.answered && !drafted()) {
      add("question", interactive.question)
    }
    if (interactive?.type === "asks") {
      for (const ask of interactive.asks) {
        const state = block.questions?.find((q) => q.id === ask.id)
        if (state?.answered || drafted(ask.id)) continue
        add("question", ask.question, ask.id)
      }
    }
    if (
      interactive?.type === "action" &&
      !block.answered &&
      !input.drafts.done.includes(block.id)
    ) {
      add("action", interactive.label)
    }
    if (
      interactive?.type === "message" &&
      !block.answered &&
      !input.drafts.messages[block.id]?.decision
    ) {
      add("message", blockName(block))
    }
    if (hasAnyDraft(input.drafts, block.id)) add("draft", "Draft not sent")
    if (block.comments.some((t) => t.status === "outdated")) {
      add("outdated", "Comment on an earlier version")
    }
    if (undelivered.has(block.id)) add("undelivered", "Not delivered · kept here")
    else if (input.unread?.includes(block.id)) add("undelivered", "Not read · kept here")
  }
  return items
}

// The batch ids that were not delivered, mapped to the blocks their items were on.
export function undeliveredBlocks(undelivered: string[], events: HubEvent[]): string[] {
  const batches = new Set(undelivered)
  return events.flatMap((e) =>
    e.type === "response" && e.block && batches.has(e.batch) ? [e.block] : [],
  )
}

function hasAnswerDraft(drafts: Stored, block: string, question?: string): boolean {
  const draft = drafts.answers[answerKey(block, question)]
  return !!draft && written(draft)
}

// Any unsent draft on the block: an answer (its Ask or one question), a tick or a comment.
function hasAnyDraft(drafts: Stored, block: string): boolean {
  const answered = Object.entries(drafts.answers).some(
    ([key, draft]) => (key === block || key.startsWith(`${block}/`)) && written(draft),
  )
  if (drafts.messages[block]?.decision) return true
  return answered || drafts.done.includes(block) || drafts.comments.some((c) => c.block === block)
}

// What a block is called in one line: its question, its action, its first heading or its kind.
export function blockName(block: BlockView): string {
  const i = block.interactive
  if (i?.type === "ask") return i.question
  if (i?.type === "asks") return i.title
  if (i?.type === "action") return i.label
  if (i?.type === "message") {
    return i.channel === "email" ? (i.subject ?? "Email") : `Message to ${i.to}`
  }
  return findHeading(block.tree) ?? block.kind
}

function findHeading(node: TreeNode): string | undefined {
  if (node.type === "heading") {
    const text = textOf(node).trim()
    if (text) return text
  }
  for (const child of node.children ?? []) {
    const found = findHeading(child)
    if (found) return found
  }
  return undefined
}

function textOf(node: TreeNode): string {
  return node.value ?? (node.children ?? []).map(textOf).join("")
}

// "change" is u: the next unread change. "thread" is Shift+N or ]: go to the next thread that needs you.
export type Shortcut = "change" | "needs" | "next" | "prev" | "activity" | "close" | "thread"

// The keys the edge tabs answer to. Off while focus is in a field, and with a modifier held.
export function shortcutFor(event: {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  target: unknown
}): Shortcut | null {
  if (event.altKey || event.ctrlKey || event.metaKey) return null
  if (shortcutTarget(event.target)) return null
  switch (event.key) {
    case "u":
      return "change"
    case "n":
      return "needs"
    case "j":
      return "next"
    case "k":
      return "prev"
    case "t":
      return "activity"
    case "N":
    case "]":
      return "thread"
    case "Escape":
      return "close"
    default:
      return null
  }
}

export function shortcutTarget(target: unknown): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null
  if (!el) return false
  if (el.isContentEditable) return true
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT"
}
