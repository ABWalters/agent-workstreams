// "Start a workstream": the draft (kept on this device), who it goes to, and the send.
import {
  type KnownSession,
  newBatchId,
  type RequestView,
  type SessionsResponse,
} from "@status-hub/contract"
import type { Ports } from "./ports.ts"
import { showsRequestCard } from "./request.ts"
import { selectable } from "./session-picker.ts"
import { createStore } from "./store.ts"
import { ApiError } from "./transport.ts"
import type { Tray, TrayEntry } from "./tray.ts"

const KEY = "status-hub:start-draft"
const OUTBOX = "status-hub:start-outbox"
// An entry is kept this long after its ring, for an Undo tapped at the last moment.
const KEEP_MS = 60_000
// How soon an Undo is repeated while its post may still arrive: well within any hold.
const SOON_MS = 1000

// A message on its way, saved so a lost answer or a restart posts it again under the same id.
type Entry = {
  id: string
  to: string
  toTitle: string
  text: string
  images: string[]
  state: "unsent" | "sent" | "cancel"
  at: number
  until: number
  ms: number
  failed?: boolean
  // The hub has answered a post of it, so "not found" means it is gone.
  answered?: boolean
}

// `images` are upload names of the pictures attached to the message.
export type StartDraft = { text: string; to: string | null; images?: string[] }

function read(raw: string | null): StartDraft {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<StartDraft> | null
    const images = Array.isArray(saved?.images) ? saved.images : []
    return {
      text: typeof saved?.text === "string" ? saved.text : "",
      to: saved?.to ?? null,
      ...(images.length > 0 ? { images } : {}),
    }
  } catch {
    return { text: "", to: null }
  }
}

export type FailedPicture = { id: number; name: string; base64: string }

type State = {
  draft: StartDraft
  data: SessionsResponse | null
  // Pictures still on their way to the hub.
  uploading: number
  // Pictures the hub did not take. Start waits until each is retried or removed.
  failed: FailedPicture[]
  error: string | null
  // Rises when something (Undo) wants the composer open.
  opens: number
  outbox: Entry[]
}

function derive(s: State, now: () => number) {
  const sessions: KnownSession[] = s.data?.sessions ?? []
  const lastUsed = s.data?.lastUsed
  const own = sessions.find((x) => x.id === s.draft.to)
  // The draft's choice if that session can still be chosen, else the last one used. A wrong
  // default would send work to the wrong agent, so a choice that ended leaves none.
  const chosen = own
    ? selectable(own)
      ? own
      : undefined
    : s.draft.to
      ? undefined
      : sessions.find((x) => x.id === lastUsed && selectable(x))
  const images = s.draft.images ?? []
  const written = s.draft.text.trim().length > 0 || images.length > 0
  return {
    ...s,
    sessions,
    images,
    chosen,
    fromDefault: chosen !== undefined && chosen.id === lastUsed,
    ended: own && !selectable(own) ? own : undefined,
    canStart: !!chosen && written && s.uploading + s.failed.length === 0,
    // Sent, as Home shows it before the hub has it; `gone` were taken back.
    outgoing: s.outbox
      .filter((e) => e.state === "unsent" || (e.state === "sent" && e.until > now()))
      .map((e) => asRequest(e, now())),
    gone: s.outbox.filter((e) => e.state === "cancel").map((e) => e.id),
  }
}

const asRequest = (e: Entry, now: number): RequestView => ({
  ...(e.failed && e.until <= now ? { unsent: true } : {}),
  id: e.id,
  at: new Date(e.at).toISOString(),
  state: "held",
  holdUntil: new Date(e.until).toISOString(),
  to: e.to,
  toTitle: e.toTitle,
  toStatus: "unknown",
  subject: "",
  text: e.text,
  images: e.images,
  sentAt: null,
  reason: null,
})

// Home's requests that get a card, with what is on its way: the hub's own copy wins once it has
// one. A sent message that is on its way has no card (see showsRequestCard).
export function withStarting(
  requests: RequestView[],
  state: { outgoing: RequestView[]; gone: string[] },
  now = Date.now(),
): RequestView[] {
  const have = new Set(requests.map((r) => r.id))
  return [...requests, ...state.outgoing.filter((r) => !have.has(r.id))].filter(
    (r) => !state.gone.includes(r.id) && showsRequestCard(r, now),
  )
}

export type StartSnapshot = ReturnType<typeof derive>
export type StartController = ReturnType<typeof createStart>

export function createStart(
  { storage, transport }: Pick<Ports, "storage" | "transport">,
  options: { tray?: Tray; now?: () => number; retryMs?: number } = {},
) {
  const { tray } = options
  const now = options.now ?? Date.now
  // The one session the composer sends to (the side panel), or null. Each has its own draft, so a
  // message written beside one chat never goes to another.
  let only: string | null = null
  const key = () => (only ? `${KEY}:${only}` : KEY)
  const bound = (draft: StartDraft) => (only ? { ...draft, to: only } : draft)
  const saved = (): Entry[] => {
    try {
      return JSON.parse(storage.get(OUTBOX) || "[]") as Entry[]
    } catch {
      return []
    }
  }
  let state: State = {
    draft: read(storage.get(KEY)),
    data: null,
    uploading: 0,
    failed: [],
    error: null,
    opens: 0,
    outbox: saved(),
  }
  const store = createStore<StartSnapshot>(derive(state, now))
  const set = (patch: Partial<State>) => {
    state = { ...state, ...patch }
    store.set(derive(state, now))
  }
  const setDraft = (next: StartDraft) => {
    const draft = bound(next)
    try {
      storage.set(key(), JSON.stringify(draft))
    } catch {
      // No storage: the draft lives until the client closes.
    }
    set({ draft })
  }
  const edit = (patch: Partial<StartDraft>) => setDraft({ ...state.draft, ...patch })
  let failures = 0

  // Uploads one picture and adds it to the draft.
  async function attach(name: string, base64: string) {
    // The hub takes four; those still on their way or failed count.
    const held = (state.draft.images?.length ?? 0) + state.uploading + state.failed.length
    if (held >= 4) return set({ error: "You can attach up to 4 images." })
    set({ uploading: state.uploading + 1 })
    try {
      const asset = await transport.upload(name, base64)
      set({ error: null })
      edit({ images: [...(state.draft.images ?? []), asset] })
    } catch (error) {
      const picture = { id: ++failures, name, base64 }
      set({ error: (error as Error).message, failed: [...state.failed, picture] })
    } finally {
      set({ uploading: state.uploading - 1 })
    }
  }
  const discard = (id: number) => set({ failed: state.failed.filter((f) => f.id !== id) })

  const save = () => {
    try {
      storage.set(OUTBOX, state.outbox.length ? JSON.stringify(state.outbox) : "")
    } catch {
      // No storage: the outbox lives as long as the client.
    }
    set({})
  }
  const drop = (entry: Entry) => {
    set({ outbox: state.outbox.filter((e) => e !== entry) })
    save()
  }
  const shown = (e: Entry): TrayEntry => ({
    id: e.id,
    kind: "start",
    title: e.toTitle,
    what: "a message",
    count: 1,
    at: e.at,
    until: e.until,
    ms: e.ms,
    state: e.failed ? "unsent" : "held",
  })

  // Puts a message back in the composer, ahead of anything written since, and asks for it.
  function restore(draft: StartDraft) {
    const since = state.draft
    const text =
      since.text && since.text !== draft.text ? `${draft.text}\n${since.text}` : draft.text
    const images = [...new Set([...(draft.images ?? []), ...(since.images ?? [])])]
    setDraft({ text, to: draft.to, ...(images.length > 0 ? { images } : {}) })
    set({ opens: state.opens + 1 })
  }
  const back = (e: Entry) => {
    const draft = { text: e.text, to: e.to, ...(e.images.length > 0 ? { images: e.images } : {}) }
    if (!only || e.to === only) return restore(draft)
    // Another session's message never enters this one's draft: it waits in Home's.
    try {
      storage.set(KEY, JSON.stringify(draft))
    } catch {}
  }

  // Tells the hub of an Undo made before it had answered.
  async function cancel(entry: Entry) {
    try {
      await transport.undoRequest(entry.id)
    } catch (error) {
      if (!(error instanceof ApiError)) return again()
      if (error.status === 409) tray?.fail(entry.id, "late")
      else if (error.status !== 404) return again()
      // An unanswered post may still arrive after this, so ask again for a while.
      else if (!entry.answered && now() < entry.until + KEEP_MS) return again(SOON_MS)
    }
    drop(entry)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  function again(ms = options.retryMs) {
    if (!options.retryMs) return
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), ms)
  }
  let posting: Promise<unknown> = Promise.resolve()
  async function post(entry: Entry) {
    const started = now()
    const { id, to, text, images } = entry
    try {
      const { holdMs } = await transport.postRequest({
        id,
        to,
        text,
        ...(images.length > 0 ? { images } : {}),
      })
      entry.answered = true
      if (entry.state === "cancel") return await cancel(entry)
      const renewed = entry.failed || entry.until <= started
      entry.state = "sent"
      entry.failed = false
      entry.ms = holdMs
      entry.until = started + holdMs
      if (renewed) entry.at = started
      tray?.learnHold(holdMs)
      if (renewed) tray?.put(shown(entry))
      else tray?.patch(id, { until: entry.until, ms: holdMs })
      save()
      // From then on the hub's own list says where it is.
      setTimeout(save, holdMs)
    } catch (error) {
      // It may have been stored all the same.
      if (entry.state === "cancel") return await cancel(entry)
      set({ error: (error as Error).message })
      if (error instanceof ApiError && error.status < 500) {
        tray?.fail(id, "refused", `Not sent. ${error.message}`)
        drop(entry)
        back(entry)
        return
      }
      entry.failed = true
      tray?.patch(id, { state: "unsent" })
      save()
      if (entry.until > now()) setTimeout(save, entry.until - now())
      again()
    }
  }
  const drain = () => {
    posting = posting.then(async () => {
      for (const entry of state.outbox) if (entry.state === "unsent") await post(entry)
    })
    return posting
  }
  async function flush() {
    for (const entry of state.outbox) {
      if (entry.state === "cancel") await cancel(entry)
      else if (entry.state === "sent" && entry.until + KEEP_MS < now()) drop(entry)
    }
    await drain()
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    setDraft,
    // Binds the composer to one session, or to none (Home).
    bind(session: string | null) {
      if (session === only) return
      only = session
      set({ draft: bound(read(storage.get(key()))) })
    },
    setText: (text: string) => edit({ text }),
    setImages: (images: string[]) => edit({ images }),
    pick: (to: string) => edit({ to }),
    // "Hand to a session": writes a request for the work of a session that ended.
    handOver(workstream: { id: string; title: string }, items: string[]) {
      const list = items.map((item) => `- ${item}`).join("\n")
      edit({
        text: `Please pick up "${workstream.title}" (workstream ${workstream.id}). This work was in progress when its session ended:\n${list}`,
      })
    },
    // Who can be chosen. A failed read keeps what was known.
    async load() {
      try {
        set({ data: await transport.getSessions() })
      } catch (error) {
        if (!state.data) set({ error: (error as Error).message })
      }
    },
    attach,
    discard,
    async retry(id: number) {
      const picture = state.failed.find((f) => f.id === id)
      if (!picture) return
      discard(id)
      await attach(picture.name, picture.base64)
    },
    // True once the message is on its way: the composer empties and the hub is asked behind it.
    // The choice stays: it is the last session used.
    submit(): boolean {
      const { chosen, canStart, images, draft } = store.getSnapshot()
      if (!chosen || !canStart) return false
      const at = now()
      const ms = tray?.holdMs() ?? 0
      const entry: Entry = {
        id: `req_${newBatchId(at)}`,
        to: chosen.id,
        toTitle: chosen.title,
        text: draft.text.trim(),
        images,
        state: "unsent",
        at,
        until: at + ms,
        ms,
      }
      set({ error: null, outbox: [...state.outbox, entry] })
      save()
      tray?.put(shown(entry))
      setDraft({ text: "", to: chosen.id })
      void drain()
      return true
    },
    // Posts what waits, and tidies what is done.
    flush,
    async undo(id: string) {
      const entry = state.outbox.find((e) => e.id === id)
      if (!entry || entry.state === "cancel") return
      if (entry.state === "sent") {
        try {
          await transport.undoRequest(id)
        } catch (error) {
          if (error instanceof ApiError && error.status === 409) {
            tray?.fail(id, "late")
            return drop(entry)
          }
          return set({ error: (error as Error).message })
        }
        drop(entry)
      }
      const unanswered = entry.state === "unsent"
      if (unanswered) entry.state = "cancel"
      tray?.remove(id)
      save()
      back(entry)
      if (unanswered) await cancel(entry)
    },
  }
}
