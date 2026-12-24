// The viewer's calls to the hub. Same origin, so no base URL. Sends go as one batch: the viewer
// never posts a single answer or comment on its own.

import type {
  ArchiveSummary,
  ArchiveView,
  BlockView,
  FileEntry,
  HubEvent,
  Notification,
  NudgeView,
  PageChanges,
  PageSession,
  SentSend,
  Stale,
  Stopped,
  Turn,
  Workstream,
} from "@status-hub/contract"
import { OPENING_GIVE_UP_MS } from "@status-hub/core"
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
  stopped: Stopped | null
  nudges: NudgeView[]
  session: PageSession | null
  files?: FileEntry[]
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
  return json<View>(`/api/workstreams/${encodeURIComponent(id)}`, {
    signal: AbortSignal.timeout(OPENING_GIVE_UP_MS),
  })
}

// Resolves or reopens one comment thread. Nothing is sent to the agent.
export async function resolveThread(workstream: string, thread: string, resolved: boolean) {
  const at = `/api/workstreams/${encodeURIComponent(workstream)}/threads/${encodeURIComponent(thread)}`
  await json(at, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ resolved }),
  })
}

export const postBatch = transport.postBatch
export const undoBatch = transport.undoBatch
export const retryBatch = transport.retryBatch

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`)
  return (await res.json()) as T
}
