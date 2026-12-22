// The web's side of the core's "start a workstream" controller (packages/core/src/start.ts),
// shared by the pill and the waiting card (Undo puts a request back here).
import { createStart, type StartDraft } from "@status-hub/core"
import { createSignal } from "solid-js"
import { storage, transport } from "./platform.ts"

export type { StartDraft }

export const start = createStart({ storage, transport })
const [state, setState] = createSignal(start.getSnapshot())
start.subscribe(() => setState(() => start.getSnapshot()))

export { state }
export const setDraft = start.setDraft
export const restore = start.restore
