// The "start a workstream" draft: the message and the chosen session, kept in this browser so a
// reload or a closed pill does not lose it. Shared by the pill and the waiting card (Undo puts a
// request back here).
import { createSignal } from "solid-js"

const KEY = "status-hub:start-draft"

// `images` are upload names of the pictures attached to the message.
export type StartDraft = { text: string; to: string | null; images?: string[] }

function read(): StartDraft {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<StartDraft> | null
    return {
      text: typeof raw?.text === "string" ? raw.text : "",
      to: raw?.to ?? null,
      ...(Array.isArray(raw?.images) && raw.images.length > 0 ? { images: raw.images } : {}),
    }
  } catch {
    return { text: "", to: null }
  }
}

const [draft, setDraftSignal] = createSignal<StartDraft>(read())
// Raised when something (Undo) wants the pill open.
const [wantOpen, setWantOpen] = createSignal(0)

export { draft, wantOpen }

export function setDraft(next: StartDraft): void {
  setDraftSignal(next)
  try {
    if (next.text || next.to || next.images?.length) localStorage.setItem(KEY, JSON.stringify(next))
    else localStorage.removeItem(KEY)
  } catch {
    // No storage: the draft lives until the page closes.
  }
}

// Puts a withdrawn request back and opens the pill on it.
export function restore(next: StartDraft): void {
  setDraft(next)
  setWantOpen((n) => n + 1)
}
