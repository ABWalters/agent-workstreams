// The core's fold store for the web page: the open page controller's own, else one for the thread,
// remembered in this browser.
import { createFolds, type FoldStore } from "@threadwrangler/core"
import { createSignal } from "solid-js"

export type { Closed } from "@threadwrangler/core"

function webFolds(core: FoldStore) {
  const [closed, setClosed] = createSignal(core.getSnapshot())
  core.subscribe(() => setClosed(core.getSnapshot()))
  return { get: (id: string): string[] | undefined => closed()[id], set: core.set }
}

const own = (thread: string) =>
  createFolds(
    {
      get: (key) => localStorage.getItem(key),
      set: (key, value) => localStorage.setItem(key, value),
    },
    thread,
  )

export type Folds = ReturnType<typeof webFolds>
const registry = new Map<string, Folds>()

export function foldsFor(thread: string): Folds {
  let folds = registry.get(thread)
  if (!folds) {
    folds = webFolds(own(thread))
    registry.set(thread, folds)
  }
  return folds
}

// The page's controller has the thread's store: the blocks use that one.
export const adoptFolds = (thread: string, core: FoldStore) => registry.set(thread, webFolds(core))

// Test seam: forget the in-memory instances, as a reload would.
export const forgetFolds = () => registry.clear()
