// What changed since the user last read a page. The record holds the text last read of each block,
// so a change is a block whose text differs, and a removed block is one the record still holds.
// Once read, a change keeps a lasting mark until the next round: a round is what the agent writes
// between two of the user's sends.

import type {
  BlockRef,
  BlockView,
  ChangeEntry,
  PageChanges,
  ReadCounts,
  ReadRequest,
} from "@threadwrangler/contract"
import { describeBlock } from "@threadwrangler/pages/mdx"
import type { ReadRecord, Snapshot } from "./ports.ts"

// Bounds on the text kept beyond the page itself (the page has its own size limits).
export const MAX_REMOVED = 40
export const MAX_KEPT_BYTES = 256 * 1024

export type PageText = {
  blocks: BlockRef[]
  updatedAt: string
  // When the user sent, oldest first.
  sends: string[]
  text: (block: string) => string
}

const round = (sends: string[], at: string) => sends.filter((sent) => sent <= at).length

type Unread = { id: string; kind: ChangeEntry["kind"]; version: number }

function unreadOf(page: PageText, record: ReadRecord): Unread[] {
  const live = new Set(page.blocks.map((b) => b.id))
  const changed = page.blocks.flatMap((ref): Unread[] => {
    const last = record.blocks[ref.id]
    if (ref.kind === "WorkInProgress") return []
    if (!last) return [{ id: ref.id, kind: ref.started ? "updated" : "new", version: ref.version }]
    if (last.version === ref.version || last.mdx === page.text(ref.id)) return []
    return [{ id: ref.id, kind: "updated", version: ref.version }]
  })
  const removed = Object.entries(record.blocks)
    .filter(([id, last]) => !live.has(id) && !/^\s*<WorkInProgress\b/.test(last.mdx))
    .map(([id, last]): Unread => ({ id, kind: "removed", version: last.version }))
  return [...changed, ...removed]
}

export function readCounts(page: PageText, record: ReadRecord | null): ReadCounts {
  if (!record) return { opened: false, fresh: 0, updated: 0 }
  const unread = unreadOf(page, record)
  const fresh = unread.filter((u) => u.kind === "new").length
  return { opened: true, fresh, updated: unread.length - fresh }
}

export function pageChanges(page: PageText, record: ReadRecord | null): PageChanges {
  if (!record) return { opened: false, entries: [] }
  const unread = unreadOf(page, record)
  const open = new Set(unread.map((u) => u.id))
  const latest = round(page.sends, page.updatedAt)
  const lasting = page.blocks.flatMap((ref): ChangeEntry[] => {
    const mark = record.marks[ref.id]
    if (!mark || open.has(ref.id) || round(page.sends, mark.changedAt) < latest) return []
    const before = mark.before
    return [
      {
        id: ref.id,
        kind: mark.kind,
        version: ref.version,
        read: true,
        ...(before ? { before: viewOf(ref.id, before), since: before.at } : {}),
      },
    ]
  })
  const fresh = unread.map((u): ChangeEntry => {
    const last = record.blocks[u.id]
    return {
      ...u,
      read: false,
      ...(last ? { before: viewOf(u.id, last), since: last.at } : {}),
      ...(u.kind === "removed" ? { after: anchorOf(page, record, u.id) } : {}),
    }
  })
  return { opened: true, entries: [...fresh, ...lasting] }
}

// The record after the user's request, or null when it changes nothing.
export function applyRead(
  page: PageText,
  record: ReadRecord | null,
  request: ReadRequest,
  at: string,
): ReadRecord | null {
  if (!record) {
    if (request.action === "unread") return null
    const blocks = Object.fromEntries(
      page.blocks.map((ref) => [ref.id, snapshot(page, ref, at)] as const),
    )
    return bounded(page, { blocks, marks: {}, order: page.blocks.map((b) => b.id) })
  }
  if (request.action === "open") return null
  const next: ReadRecord = {
    blocks: { ...record.blocks },
    marks: { ...record.marks },
    order: mergeOrder(page, record),
  }
  let touched = false
  if (request.action === "unread") {
    for (const id of request.ids) {
      const mark = next.marks[id]
      if (!mark) continue
      if (mark.before) next.blocks[id] = mark.before
      else delete next.blocks[id]
      delete next.marks[id]
      touched = true
    }
  } else {
    const unread = unreadOf(page, record)
    // A read counts only for the version the user was shown.
    const wanted =
      request.action === "all"
        ? unread
        : unread.filter((u) => request.items.some((i) => i.id === u.id && i.version === u.version))
    for (const { id, kind } of wanted) {
      const ref = page.blocks.find((b) => b.id === id)
      const changedAt = ref?.updatedAt ?? at
      next.marks[id] = { kind, changedAt, before: record.blocks[id] ?? null }
      if (ref) next.blocks[id] = snapshot(page, ref, at)
      else delete next.blocks[id]
      touched = true
    }
  }
  return touched ? bounded(page, next) : null
}

// For a change the hub made from the user's own act (a settled answer): a user who had read the
// block as it was has read it as it is now. Null when they had not, so that change stays unread.
export function carryRead(
  record: ReadRecord | null,
  id: string,
  was: { version: number; mdx: string },
  now: Snapshot,
): ReadRecord | null {
  const last = record?.blocks[id]
  if (!record || !last || (last.version !== was.version && last.mdx !== was.mdx)) return null
  return { ...record, blocks: { ...record.blocks, [id]: now } }
}

function snapshot(page: PageText, ref: BlockRef, at: string): Snapshot {
  return { version: ref.version, mdx: page.text(ref.id), at }
}

// Page order, with each block no longer on the page kept after the one it followed.
function mergeOrder(page: PageText, record: ReadRecord): string[] {
  const order = page.blocks.map((b) => b.id)
  record.order.forEach((id, i) => {
    // A removed block that was read keeps its place while its mark lasts: unread brings it back.
    if (order.includes(id) || !(id in record.blocks || id in record.marks)) return
    const prior = record.order
      .slice(0, i)
      .reverse()
      .find((p) => order.includes(p))
    order.splice(prior === undefined ? 0 : order.indexOf(prior) + 1, 0, id)
  })
  return order
}

function anchorOf(page: PageText, record: ReadRecord, id: string): string | null {
  const order = mergeOrder(page, record)
  const live = new Set(page.blocks.map((b) => b.id))
  return (
    order
      .slice(0, order.indexOf(id))
      .reverse()
      .find((p) => live.has(p)) ?? null
  )
}

// Drops marks of earlier rounds, then the oldest removed blocks and old texts over the bounds.
function bounded(page: PageText, record: ReadRecord): ReadRecord {
  const live = new Set(page.blocks.map((b) => b.id))
  const latest = round(page.sends, page.updatedAt)
  const marks = Object.fromEntries(
    Object.entries(record.marks).filter(([, m]) => round(page.sends, m.changedAt) >= latest),
  )
  let bytes = 0
  let removed = 0
  const fits = (mdx: string) => {
    bytes += Buffer.byteLength(mdx)
    return bytes <= MAX_KEPT_BYTES
  }
  const blocks = { ...record.blocks }
  const gone = Object.entries(blocks)
    .filter(([id]) => !live.has(id))
    .sort(([, a], [, b]) => b.at.localeCompare(a.at))
  for (const [id, last] of gone) {
    if (++removed > MAX_REMOVED || !fits(last.mdx)) delete blocks[id]
  }
  for (const [id, mark] of Object.entries(marks)) {
    if (mark.before && !fits(mark.before.mdx)) marks[id] = { ...mark, before: null }
  }
  const order = record.order.filter((id) => live.has(id) || id in blocks || id in marks)
  return { blocks, marks, order }
}

// Old text as a read-only block. Text the viewer can no longer parse is shown as it was written.
function viewOf(id: string, last: Snapshot): BlockView {
  const at = last.at
  const base = {
    id,
    answered: false,
    chosen: [],
    changed: null,
    comments: [],
    version: last.version,
    createdAt: at,
    updatedAt: at,
  }
  try {
    const { kind, tree, interactive } = describeBlock(id, last.mdx, { internal: true })
    return { ...base, kind, tree, interactive }
  } catch {
    const text = { type: "text", value: last.mdx }
    const tree = { type: "root", children: [{ type: "paragraph", children: [text] }] }
    return { ...base, kind: "markdown", tree, interactive: null }
  }
}

// The request body, or null when it is not one of the four shapes.
export function parseReadRequest(body: Record<string, unknown>): ReadRequest | null {
  const { action, items, ids } = body
  if (action === "open" || action === "all") return { action }
  if (action === "unread" && Array.isArray(ids) && ids.every((i) => typeof i === "string")) {
    return { action, ids }
  }
  const item = (i: unknown) =>
    typeof (i as { id?: unknown })?.id === "string" &&
    typeof (i as { version?: unknown }).version === "number"
  if (action === "read" && Array.isArray(items) && items.every(item)) {
    return { action, items: items as { id: string; version: number }[] }
  }
  return null
}
