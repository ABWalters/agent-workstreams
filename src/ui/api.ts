// The viewer's calls to the hub. Same origin, so no base URL. Sends go as one batch: the viewer
// never posts a single answer or comment on its own.

import type {
  ArchiveSummary,
  ArchiveView,
  BlockView,
  HubEvent,
  Notification,
  NudgeView,
  PageChanges,
  SentSend,
  Stale,
  Turn,
  Workstream,
} from "@status-hub/contract"
import { transport } from "./platform.ts"

export type View = {
  workstream: Workstream
  turn: Turn
  undelivered: string[]
  sends: SentSend[]
  blocks: BlockView[]
  events: HubEvent[]
  notes: Notification[]
  changes: PageChanges
  archives: ArchiveSummary[]
  stale: Stale | null
  nudges: NudgeView[]
}

export function getArchive(workstream: string, archive: string): Promise<ArchiveView> {
  return json<ArchiveView>(
    `/api/workstreams/${encodeURIComponent(workstream)}/archive/${encodeURIComponent(archive)}`,
  )
}

// Tells the hub what was read. A lost call only leaves the mark where it was.
export const postReads = transport.postReads

export { BatchRejected, type BatchSent, type ItemError, SendUnanswered } from "@status-hub/core"

// Tells the hub where to push "needs you" notices (a native shell only).
export async function registerPushToken(token: string): Promise<void> {
  await fetch("/api/push/tokens", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  })
}

export const getHome = transport.getHome

export function getWorkstream(id: string): Promise<View> {
  return json<View>(`/api/workstreams/${encodeURIComponent(id)}`)
}

export const postBatch = transport.postBatch
export const undoBatch = transport.undoBatch
export const retryBatch = transport.retryBatch

// The chat card's path: one answer or tick, sent at once through the card's own tool.
export type Reply = {
  block: string | null
  kind: "answer" | "done" | "comment"
  question?: string
  choice?: string[]
  skipped?: boolean
  text?: string
  quote?: string
  anchor?: string
  // The Ask version the card showed; the hub rejects the answer if it changed.
  fingerprint?: string
}

async function json<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`)
  return (await res.json()) as T
}
