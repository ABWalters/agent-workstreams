// The web's side of the core's "start a workstream" controller (packages/core/src/start.ts),
// shared by the pill and the waiting card (Undo puts a request back here).
import { createStart, type StartDraft } from "@status-hub/core"
import { createSignal } from "solid-js"
import { panelSession } from "./panel.ts"
import { storage, transport } from "./platform.ts"

export type { StartDraft }

function make(only: string | null) {
  const start = createStart({ storage, transport }, only)
  const [state, setState] = createSignal(start.getSnapshot())
  start.subscribe(() => setState(() => start.getSnapshot()))
  return { start, state }
}

// One composer for Home, and one for each session a panel shows.
const made = new Map<string, ReturnType<typeof make>>()
export function startFor(only = panelSession()) {
  const key = only ?? ""
  const found = made.get(key) ?? make(only)
  made.set(key, found)
  return found
}

export const setDraft = (draft: StartDraft) => startFor().start.setDraft(draft)
export const restore = (draft: StartDraft) => startFor().start.restore(draft)
