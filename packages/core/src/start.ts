// "Start a workstream": the draft (kept on this device), who it goes to, and the send.
import type { KnownSession, SessionsResponse } from "@status-hub/contract"
import type { Ports } from "./ports.ts"
import { selectable } from "./session-picker.ts"
import { createStore } from "./store.ts"

const KEY = "status-hub:start-draft"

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

type State = {
  draft: StartDraft
  data: SessionsResponse | null
  busy: boolean
  // Pictures still on their way to the hub.
  uploading: number
  error: string | null
  // Rises when something (Undo) wants the composer open.
  opens: number
}

function derive(s: State) {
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
    canStart: !!chosen && written && !s.busy && s.uploading === 0,
  }
}

export type StartSnapshot = ReturnType<typeof derive>
export type StartController = ReturnType<typeof createStart>

export function createStart({ storage, transport }: Pick<Ports, "storage" | "transport">) {
  let state: State = {
    draft: read(storage.get(KEY)),
    data: null,
    busy: false,
    uploading: 0,
    error: null,
    opens: 0,
  }
  const store = createStore<StartSnapshot>(derive(state))
  const set = (patch: Partial<State>) => {
    state = { ...state, ...patch }
    store.set(derive(state))
  }
  const setDraft = (draft: StartDraft) => {
    try {
      storage.set(KEY, JSON.stringify(draft))
    } catch {
      // No storage: the draft lives until the client closes.
    }
    set({ draft })
  }
  const edit = (patch: Partial<StartDraft>) => setDraft({ ...state.draft, ...patch })

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    setDraft,
    setText: (text: string) => edit({ text }),
    setImages: (images: string[]) => edit({ images }),
    pick: (to: string) => edit({ to }),
    // Puts a withdrawn request back and asks for the composer.
    restore(draft: StartDraft) {
      setDraft(draft)
      set({ opens: state.opens + 1 })
    },
    // Who can be chosen. A failed read keeps what was known.
    async load() {
      try {
        set({ data: await transport.getSessions() })
      } catch (error) {
        if (!state.data) set({ error: (error as Error).message })
      }
    },
    // Uploads one picture and adds it to the draft.
    async attach(name: string, base64: string) {
      // The hub takes four; those still on their way count.
      if ((state.draft.images?.length ?? 0) + state.uploading >= 4) {
        return set({ error: "You can attach up to 4 images." })
      }
      set({ uploading: state.uploading + 1 })
      try {
        const asset = await transport.upload(name, base64)
        set({ error: null })
        edit({ images: [...(state.draft.images ?? []), asset] })
      } catch (error) {
        set({ error: (error as Error).message })
      } finally {
        set({ uploading: state.uploading - 1 })
      }
    },
    // True when the hub took it. The choice stays: it is the last session used.
    async submit(): Promise<boolean> {
      const { chosen, canStart, images, draft } = store.getSnapshot()
      if (!chosen || !canStart) return false
      set({ busy: true, error: null })
      try {
        await transport.postRequest({
          to: chosen.id,
          text: draft.text.trim(),
          ...(images.length > 0 ? { images } : {}),
        })
        setDraft({ text: "", to: chosen.id })
        return true
      } catch (error) {
        set({ error: (error as Error).message })
        return false
      } finally {
        set({ busy: false })
      }
    },
  }
}
