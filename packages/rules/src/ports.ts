import type {
  Batch,
  BatchReceipt,
  BlockRef,
  CreateWorkstreamBody,
  HomeResponse,
  ReplyBatchBody,
  Workstream,
  WorkstreamView,
} from "@status-hub/contract"
import type { HubError } from "./errors.ts"

// What the service needs from storage. Calls are synchronous: a mode's storage (SQLite in a
// Durable Object) answers in-process, so a read followed by a write cannot interleave.
export type AnswerStore = {
  workstreams(): Workstream[]
  workstream(id: string): Workstream | undefined
  // Replaces the record of a workstream that exists.
  updateWorkstream(workstream: Workstream): void
  insertWorkstream(workstream: Workstream): void
  batches(workstream: string): Batch[]
  batch(id: string): Batch | undefined
  // Batches not yet read by an agent, of every workstream.
  openBatches(): Batch[]
  putBatch(batch: Batch): void
  putSubscription(sub: Subscription): void
  // Marks every subscription of the session on the workstream as seen.
  touchSubscriptions(workstream: string, session: string, seenAt: string): void
  dropSubscription(id: string): void
  subscriptions(workstream: string): Subscription[]
}

export type Subscription = { id: string; workstream: string; session: string; seenAt: string }

// An outcome that can cross a process boundary (Workers RPC drops error classes).
export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; status: HubError["status"]; error: string }

// What an HTTP adapter calls. Asynchronous, because the hub may live in another isolate.
export type HubPort = {
  view(workstream: string): Promise<Result<WorkstreamView>>
  home(): Promise<Result<HomeResponse>>
  list(): Promise<Result<Workstream[]>>
  create(body: CreateWorkstreamBody, owner: string | null): Promise<Result<Workstream>>
  reply(workstream: string, body: ReplyBatchBody): Promise<Result<BatchReceipt>>
}

// One live block: its record and its MDX.
export type StoredBlock = { ref: BlockRef; source: string }

export type PageStore = Pick<AnswerStore, "workstream" | "updateWorkstream" | "batches"> & {
  // The page's live blocks, in page order.
  blocks(workstream: string): StoredBlock[]
  // Replaces them all, at once.
  setBlocks(workstream: string, blocks: StoredBlock[]): void
}
