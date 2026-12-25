// Moving unfinished threads from one hub to another: what a thread is made of, what changes on the
// way, and how it is written. Only threads the other hub does not have are written, so a second run
// changes nothing.
import { type Archive, type Batch, type HubEvent, isThreadId } from "@threadwrangler/contract"
import { HubError } from "./errors.ts"
import { NO_LISTENER } from "./hub/hub.ts"
import { isBlockId } from "./hub/ids.ts"
import type { HubStore, Page, ReadRecord } from "./hub/ports.ts"

export const TRANSFER_FORMAT = "threadwrangler-threads"

export type ThreadRecord = {
  page: Page
  // The source of each block on the page.
  sources: Record<string, string>
  archives: Archive[]
  events: HubEvent[]
  batches: Batch[]
  reads: ReadRecord | null
}

export type TransferFile = {
  format: typeof TRANSFER_FORMAT
  version: 1
  threads: { record: ThreadRecord; assets: { name: string; base64: string }[] }[]
}

// "taken": the id belongs to another thread there, so this one is left out.
export type ImportOutcome = "imported" | "would import" | "already there" | "taken"

// A send the agent has not read or answered. It was on its way to a session the new hub does not
// know, so it waits there for whoever listens next.
export const unheard = (batch: Batch): boolean =>
  !batch.nudge &&
  (batch.state === "held" ||
    batch.state === "undelivered" ||
    (batch.state === "sent" && !batch.ackedAt && !batch.pickedAt))

function requeued(batch: Batch): Batch {
  if (unheard(batch)) {
    const { listener: _listener, sentAt: _sentAt, ...rest } = batch
    return { ...rest, state: "undelivered", wake: { delivered: false, reason: NO_LISTENER } }
  }
  if (batch.nudge && batch.state === "held") {
    const wake = { delivered: false, reason: "the server stopped before the nudge was sent" }
    return { ...batch, state: "undelivered", wake }
  }
  return batch
}

// The sessions that own or hold a thread run beside the old hub, and so does its start request.
function detached(page: Page): Page {
  const { holder: _holder, request: _request, ...rest } = page
  return { ...rest, owner: null, createdBy: null }
}

function check(record: ThreadRecord): void {
  const refuse = (why: string): never => {
    throw new HubError(`not a thread record: ${why}`)
  }
  const { page, sources, archives, events, batches } = record ?? {}
  if (typeof page?.id !== "string" || !isThreadId(page.id)) refuse("bad thread id")
  if (typeof page.title !== "string" || typeof page.createdAt !== "string") refuse("bad page")
  if (page.state === "finished" || page.archived) refuse(`${page.id} is finished or archived`)
  if (![page.blocks, archives, events, batches].every(Array.isArray)) refuse("a list is missing")
  for (const block of page.blocks) {
    if (!isBlockId(block.id) || typeof sources?.[block.id] !== "string") refuse("bad block")
  }
  if (archives.some((a) => typeof a?.id !== "string")) refuse("bad archive")
  if (batches.some((b) => typeof b?.id !== "string" || b.thread !== page.id)) refuse("bad batch")
}

// The caller makes the writes one transaction.
export function importThread(store: HubStore, record: ThreadRecord, dry: boolean): ImportOutcome {
  check(record)
  const { id, createdAt } = record.page
  if (store.has(id)) return store.readPage(id).createdAt === createdAt ? "already there" : "taken"
  if (dry) return "would import"
  store.writePage(detached(record.page))
  for (const { id: block } of record.page.blocks) {
    store.writeBlock(id, block, record.sources[block] as string)
  }
  for (const archive of record.archives) store.writeArchive(id, archive)
  for (const event of record.events) store.appendEvent(id, event)
  for (const batch of record.batches) store.writeBatch(requeued(batch))
  if (record.reads) store.saveReads(id, record.reads)
  return "imported"
}
