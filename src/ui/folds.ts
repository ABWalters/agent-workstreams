// The core's fold store for the web page: one for each thread, remembered in this browser.
import { createFolds } from "@threadwrangler/core"
import { createSignal } from "solid-js"

export type { Closed } from "@threadwrangler/core"

function webFolds(thread: string) {
  const storage = {
    get: (key: string) => localStorage.getItem(key),
    set: (key: string, value: string) => localStorage.setItem(key, value),
  }
  const core = createFolds(storage, thread)
  const [closed, setClosed] = createSignal(core.getSnapshot())
  core.subscribe(() => setClosed(core.getSnapshot()))
  return { get: (id: string): string[] | undefined => closed()[id], set: core.set }
}

export type Folds = ReturnType<typeof webFolds>
const registry = new Map<string, Folds>()

export function foldsFor(thread: string): Folds {
  let folds = registry.get(thread)
  if (!folds) {
    folds = webFolds(thread)
    registry.set(thread, folds)
  }
  return folds
}

// Test seam: forget the in-memory instances, as a reload would.
export const forgetFolds = () => registry.clear()
