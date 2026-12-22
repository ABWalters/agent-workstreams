// Which headings are closed on each workstream, remembered on this device: section id to the hashes
// its pieces had when it was closed (or last read).
import { createSignal } from "solid-js"

export type Closed = Record<string, string[]>

const key = (workstream: string) => `status-hub:folds:${workstream}`

function createFolds(workstream: string) {
  let start: Closed = {}
  try {
    start = JSON.parse(localStorage.getItem(key(workstream)) ?? "{}") as Closed
  } catch {}
  const [closed, setClosed] = createSignal<Closed>(start)
  const commit = (next: Closed) => {
    setClosed(next)
    try {
      localStorage.setItem(key(workstream), JSON.stringify(next))
    } catch {
      // Storage full or disabled: the sections open again on the next load.
    }
  }
  return {
    get: (id: string): string[] | undefined => closed()[id],
    set(entries: { id: string; hashes: string[] }[], close: boolean) {
      const next = { ...closed() }
      for (const e of entries) {
        if (close) next[e.id] = e.hashes
        else delete next[e.id]
      }
      commit(next)
    },
  }
}

export type Folds = ReturnType<typeof createFolds>
const registry = new Map<string, Folds>()

export function foldsFor(workstream: string): Folds {
  let folds = registry.get(workstream)
  if (!folds) {
    folds = createFolds(workstream)
    registry.set(workstream, folds)
  }
  return folds
}

// Test seam: forget the in-memory instances, as a reload would.
export const forgetFolds = () => registry.clear()
