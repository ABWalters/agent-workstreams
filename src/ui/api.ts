// The viewer's calls to the hub. Same origin, so no base URL. Sends go as one batch: the viewer
// never posts a single answer or comment on its own.
import type {
  ArchiveSummary,
  ArchiveView,
  BatchItem,
  BlockView,
  HomeResponse,
  HubEvent,
  Notification,
  NudgeView,
  SentSend,
  Stale,
  Turn,
  Workstream,
} from "../shared/types.ts"

export type View = {
  workstream: Workstream
  turn: Turn
  undelivered: string[]
  sends: SentSend[]
  blocks: BlockView[]
  events: HubEvent[]
  notes: Notification[]
  archives: ArchiveSummary[]
  stale: Stale | null
  nudges: NudgeView[]
}

export function getArchive(workstream: string, archive: string): Promise<ArchiveView> {
  return json<ArchiveView>(
    `/api/workstreams/${encodeURIComponent(workstream)}/archive/${encodeURIComponent(archive)}`,
  )
}

// One rejected item of a 400: `index` is its position in the batch the viewer sent.
export type ItemError = { index: number; error: string }

export type BatchSent = { batch: string; holdUntil: string }

// A 400 from the batch route: nothing was stored, and each rejected item says why.
export class BatchRejected extends Error {
  constructor(readonly items: ItemError[]) {
    super("Some items could not be sent")
  }
}

// What a live `change` carries. `batch` is set when a submission lands, is undone or is sent.
// `home` is false only for a page write that leaves Home as it was.
export type Change = { workstream: string; home: boolean; batch?: { id: string; state: string } }

// The hub gave no answer to a send (the network dropped): the batch may or may not be stored.
export class SendUnanswered extends Error {
  constructor() {
    super("The send did not reach the hub. Send again; nothing was lost.")
  }
}

// Tells the hub where to push "needs you" notices (a native shell only).
export async function registerPushToken(token: string): Promise<void> {
  await fetch("/api/push/tokens", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  })
}

export function getHome(): Promise<HomeResponse> {
  return json<HomeResponse>("/api/home")
}

export function getWorkstream(id: string): Promise<View> {
  return json<View>(`/api/workstreams/${encodeURIComponent(id)}`)
}

// `id` is the batch id the viewer made (see shared/batch-id.ts). Sending the same id with the same
// items again returns the batch the hub already stored.
export async function postBatch(
  workstream: string,
  items: BatchItem[],
  id: string,
): Promise<BatchSent> {
  const res = await fetch(`/api/w/${encodeURIComponent(workstream)}/batches`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, items }),
  }).catch(() => {
    throw new SendUnanswered()
  })
  // The hub may have stored the batch even when its answer cannot be read, so the page keeps the id.
  const parsed = await res.json().catch(() => (res.ok ? null : {}))
  if (parsed === null) throw new SendUnanswered()
  const data = parsed as Record<string, unknown>
  if (res.status === 400) throw new BatchRejected(itemErrors(data))
  if (!res.ok || typeof data.batch !== "string") {
    throw new Error(typeof data.error === "string" ? data.error : `HTTP ${res.status}`)
  }
  return { batch: data.batch, holdUntil: String(data.holdUntil) }
}

// Undo is allowed until the hold ends; after that the server answers 409 with the reason.
export async function undoBatch(id: string): Promise<void> {
  const res = await fetch(`/api/batches/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
  })
  if (res.status === 204) return
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(data.error ?? `HTTP ${res.status}`)
}

// Sends an undelivered batch again. The hub answers 202 and tells the page of the outcome by change.
export async function retryBatch(id: string): Promise<void> {
  const res = await fetch(`/api/batches/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    headers: { "content-type": "application/json" },
  })
  if (res.status === 202) return
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(data.error ?? `HTTP ${res.status}`)
}

// The chat card's path: one answer or tick, sent at once through the card's own tool.
export type Reply = {
  block: string | null
  kind: "answer" | "done" | "comment"
  question?: string
  choice?: string[]
  text?: string
  quote?: string
  anchor?: string
  // The Ask version the card showed; the hub rejects the answer if it changed.
  fingerprint?: string
}

function itemErrors(data: Record<string, unknown>): ItemError[] {
  const list = Array.isArray(data.items) ? data.items : []
  return list.map((raw) => {
    const e = (raw ?? {}) as Record<string, unknown>
    return {
      index: typeof e.index === "number" ? e.index : -1,
      error: String(e.error ?? "not accepted"),
    }
  })
}

async function json<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`)
  return (await res.json()) as T
}
