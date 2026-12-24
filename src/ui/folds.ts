// The core's fold store for the web page: one for each workstream, remembered in this browser.
import { createFolds } from "@status-hub/core"
import { createSignal } from "solid-js"

export type { Closed } from "@status-hub/core"

function webFolds(workstream: string) {
  const storage = {
    get: (key: string) => localStorage.getItem(key),
    set: (key: string, value: string) => localStorage.setItem(key, value),
  }
  const core = createFolds(storage, workstream)
  const [closed, setClosed] = createSignal(core.getSnapshot())
  core.subscribe(() => setClosed(core.getSnapshot()))
  return { get: (id: string): string[] | undefined => closed()[id], set: core.set }
}

export type Folds = ReturnType<typeof webFolds>
const registry = new Map<string, Folds>()

export function foldsFor(workstream: string): Folds {
  let folds = registry.get(workstream)
  if (!folds) {
    folds = webFolds(workstream)
    registry.set(workstream, folds)
  }
  return folds
}

// Test seam: forget the in-memory instances, as a reload would.
export const forgetFolds = () => registry.clear()
