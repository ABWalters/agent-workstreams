// The hub's HTTP routes, over whatever fetch the client has. Only what moved areas call.
import type {
  ArchiveView,
  BatchItem,
  FileDetail,
  HomeResponse,
  KnownSession,
  PageResponse,
  ReadRequest,
  SessionsResponse,
  SettingsPatch,
  SettingsResponse,
} from "@threadwrangler/contract"

export type FetchLike = (
  url: string,
  init?: {
    method?: string
    headers?: Record<string, string>
    body?: string
    signal?: AbortSignal
  },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text?(): Promise<string> }>

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

// One rejected item of a 400: `index` is its position in the batch that was sent.
export type ItemError = { index: number; error: string }

// `holdMs` is what is left of the hold, by the hub's clock.
export type BatchSent = { batch: string; holdUntil: string; holdMs: number }

// A 400 from the batch route: nothing was stored, and each rejected item says why.
export class BatchRejected extends Error {
  constructor(readonly items: ItemError[]) {
    super("Some items could not be sent")
  }
}

// The hub gave no answer to a send: the batch may or may not be stored.
export class SendUnanswered extends Error {
  constructor() {
    super("The send did not reach the server. Nothing is lost.")
  }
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

export type TransportPort = ReturnType<typeof createHttpTransport>

export function createHttpTransport(fetch: FetchLike, base = "") {
  const send = (path: string, method: string, body?: unknown, signal?: AbortSignal) =>
    fetch(`${base}${path}`, {
      method,
      ...(signal ? { signal } : {}),
      headers: { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  const refused = async (res: Awaited<ReturnType<FetchLike>>) => {
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    return new ApiError(data.error ?? `HTTP ${res.status}`, res.status)
  }
  const call = async (path: string, method: string, body?: unknown, signal?: AbortSignal) => {
    const res = await send(path, method, body, signal)
    if (!res.ok) throw await refused(res)
    return res
  }
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetch(`${base}${path}`)
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`)
    return (await res.json()) as T
  }
  const settings = async (path: string, method: string, body?: unknown) =>
    (await (await call(path, method, body)).json()) as SettingsResponse
  const part = encodeURIComponent
  return {
    getHome: () => get<HomeResponse>("/api/home"),
    getThread: (id: string) => get<PageResponse>(`/api/threads/${encodeURIComponent(id)}`),
    // A text the hub stored for a thread, such as a diff too big for a fence.
    getAssetText: async (thread: string, name: string): Promise<string> => {
      const res = await fetch(`${base}/api/threads/${part(thread)}/assets/${part(name)}`)
      if (!res.ok || !res.text) throw new Error(`asset: ${res.status}`)
      return res.text()
    },
    getFile: (thread: string, file: string) =>
      get<FileDetail>(`/api/threads/${part(thread)}/files/${part(file)}`),
    markFileRead: async (thread: string, file: string, version: number): Promise<void> => {
      await call(`/api/threads/${part(thread)}/files/${part(file)}/read`, "POST", { version })
    },
    // Throws an ApiError 404 on a hub from before Settings.
    getSettings: () => settings("/api/settings", "GET"),
    patchSettings: (patch: SettingsPatch) => settings("/api/settings", "PATCH", patch),
    saveVoiceKey: (key: string) => settings("/api/settings/voice-key", "PUT", { key }),
    removeVoiceKey: () => settings("/api/settings/voice-key", "DELETE"),
    testVoiceKey: () => settings("/api/settings/voice-key/test", "POST"),
    // Someone is using this client, so the hub holds "needs you" notifications. Best effort.
    reportActive: async (): Promise<void> => {
      await call("/api/active", "POST", {}).catch(() => {})
    },
    testPush: async (token: string): Promise<void> => {
      await call("/api/push/test", "POST", { token })
    },
    getSessions: async () =>
      (await (await call("/api/sessions", "GET")).json()) as SessionsResponse,
    // One session by id (a subagent's id answers with its main chat), or null when the hub does
    // not know it.
    getSession: async (id: string): Promise<KnownSession | null> => {
      const res = await fetch(`${base}/api/sessions/${part(id)}`)
      if (res.status === 404) return null
      if (!res.ok) throw await refused(res)
      return (await res.json()) as KnownSession
    },
    // A lost call only leaves the mark where it was.
    // False when the hub did not take it, so the change is still unread there.
    async getArchive(thread: string, archive: string): Promise<ArchiveView> {
      const path = `/api/threads/${part(thread)}/archive/${part(archive)}`
      const res = await send(path, "GET")
      if (!res.ok) throw new Error(`archive: ${res.status}`)
      return (await res.json()) as ArchiveView
    },
    // Resolves or reopens one comment. Nothing is sent to the agent.
    async resolveComment(thread: string, comment: string, resolved: boolean) {
      const path = `/api/threads/${part(thread)}/comments/${part(comment)}`
      const res = await send(path, "POST", { resolved })
      if (!res.ok) throw new Error(`resolve: ${res.status}`)
    },
    postReads: (thread: string, request: ReadRequest): Promise<boolean> =>
      send(`/api/threads/${part(thread)}/reads`, "POST", request).then(
        (res) => res.ok,
        () => false,
      ),
    shelf: async (thread: string, action: string, until?: string): Promise<void> => {
      const res = await send(`/api/threads/${part(thread)}/shelf`, "POST", {
        action,
        until,
      })
      if (res.status !== 204) throw await refused(res)
    },
    // True when leaving the page archived it. A lost call leaves it for the next visit.
    leave: (thread: string): Promise<boolean> =>
      send(`/api/threads/${part(thread)}/leave`, "POST", {}).then(
        async (res) => res.ok && ((await res.json()) as { archived?: boolean }).archived === true,
        () => false,
      ),
    // Resolves with the hub's answer, whatever it is; rejects only when none came.
    nudge: async (thread: string, id: string) => {
      const res = await send(`/api/threads/${part(thread)}/nudges`, "POST", { id })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      return { ok: res.ok, status: res.status, data }
    },
    // Starts a thread: a message (and pictures) to a session. The same id returns the request
    // the hub already stored.
    postRequest: async (input: {
      id: string
      to: string
      text: string
      images?: string[]
    }): Promise<{ holdMs: number }> => {
      const res = await send("/api/requests", "POST", input).catch(() => {
        throw new SendUnanswered()
      })
      if (!res.ok) throw await refused(res)
      const data = (await res.json().catch(() => ({}))) as { holdMs?: number }
      return { holdMs: Number(data.holdMs) || 0 }
    },
    // Stores a picture for a request and answers with its name.
    upload: async (name: string, base64: string): Promise<string> => {
      const res = await call("/api/uploads", "POST", { name, base64 })
      return ((await res.json()) as { asset: string }).asset
    },
    // Turns a recording (base64) into text.
    transcribe: async (
      clip: { audio: string; mime: string; seconds: number },
      signal?: AbortSignal,
    ): Promise<string> => {
      const res = await call(
        "/api/transcribe",
        "POST",
        { ...clip, seconds: Math.max(1, Math.round(clip.seconds)) },
        signal,
      )
      return ((await res.json()) as { text: string }).text
    },
    // The same id with the same items returns the batch the hub already stored.
    postBatch: async (thread: string, items: BatchItem[], id: string): Promise<BatchSent> => {
      const res = await send(`/api/threads/${part(thread)}/batches`, "POST", { id, items }).catch(
        () => {
          throw new SendUnanswered()
        },
      )
      // It may be stored even when its answer cannot be read.
      const parsed = await res.json().catch(() => (res.ok ? null : {}))
      if (parsed === null) throw new SendUnanswered()
      const data = parsed as Record<string, unknown>
      if (res.status === 400) throw new BatchRejected(itemErrors(data))
      if (!res.ok || typeof data.batch !== "string") {
        const why = typeof data.error === "string" ? data.error : `HTTP ${res.status}`
        throw new ApiError(why, res.status)
      }
      return {
        batch: data.batch,
        holdUntil: String(data.holdUntil),
        holdMs: Number(data.holdMs) || 0,
      }
    },
    // Allowed until the hold ends; after that the hub says why not.
    undoBatch: async (id: string): Promise<void> => {
      const res = await send(`/api/batches/${part(id)}`, "DELETE")
      if (res.status !== 204) throw await refused(res)
    },
    retryBatch: async (id: string): Promise<void> => {
      const res = await send(`/api/batches/${part(id)}/retry`, "POST")
      if (res.status !== 202) throw await refused(res)
    },
    // Stores a picture for a thread and answers with its name.
    uploadAsset: async (thread: string, name: string, base64: string): Promise<string> => {
      const res = await call(`/api/threads/${part(thread)}/assets`, "POST", { name, base64 })
      return ((await res.json()) as { asset: string }).asset
    },
    undoRequest: async (id: string): Promise<void> => {
      await call(`/api/requests/${part(id)}`, "DELETE")
    },
    retryRequest: async (id: string, to?: string): Promise<void> => {
      await call(`/api/requests/${part(id)}/retry`, "POST", to ? { to } : {})
    },
  }
}
