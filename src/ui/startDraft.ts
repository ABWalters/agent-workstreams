// The web's side of the core's "start a thread" controller (packages/core/src/start.ts),
// shared by the pill and the waiting card (Undo puts a request back here).
import { createStart, type StartDraft } from "@threadwrangler/core"
import { createSignal } from "solid-js"
import { storage, transport, tray } from "./platform.ts"

export type { StartDraft }

export const start = createStart({ storage, transport }, { tray, retryMs: 5000 })
const [state, setState] = createSignal(start.getSnapshot())
start.subscribe(() => setState(() => start.getSnapshot()))

export { state }
export const setDraft = start.setDraft
