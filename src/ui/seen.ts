// What this browser has seen of each workstream's blocks: `{ blockId: versionSeen }`, kept in
// localStorage per workstream. A block whose id is not there is New; one whose version is above the
// version seen is Updated. A workstream never opened here has no record, so nothing is marked on the
// first visit; the page records what it shows then.
import { createSignal } from "solid-js"

export type Seen = Record<string, number>
export type Versioned = { id: string; version: number }
export type Unseen = { id: string; state: "new" | "updated"; version: number }

const key = (workstream: string) => `status-hub:seen:${workstream}`

export function readSeen(
  workstream: string,
  storage: Storage | null = defaultStorage(),
): Seen | null {
  try {
    const raw = storage?.getItem(key(workstream))
    return raw ? (JSON.parse(raw) as Seen) : null
  } catch {
    return null
  }
}

export function writeSeen(
  workstream: string,
  seen: Seen,
  storage: Storage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(key(workstream), JSON.stringify(seen))
  } catch {
    // Storage full or disabled: the marks simply come back on the next load.
  }
}

// The unseen blocks, in page order. No record means the workstream was never opened: nothing is new.
export function unseenBlocks(blocks: Versioned[], seen: Seen | null): Unseen[] {
  if (seen === null) return []
  return blocks.flatMap((b): Unseen[] => {
    if (!(b.id in seen)) return [{ id: b.id, state: "new", version: b.version }]
    if (b.version > (seen[b.id] ?? 0)) return [{ id: b.id, state: "updated", version: b.version }]
    return []
  })
}

// The shared seen-state of one workstream, reactive for the page and the attention list.
export type SeenState = ReturnType<typeof createSeen>

export function createSeen(workstream: string, storage: Storage | null = defaultStorage()) {
  const [seen, setSeen] = createSignal<Seen | null>(readSeen(workstream, storage))
  const commit = (next: Seen) => {
    setSeen(next)
    writeSeen(workstream, next, storage)
  }
  return {
    // The first visit records every current block as seen and marks nothing. Returns true then.
    init(blocks: Versioned[]): boolean {
      if (seen() !== null) return false
      commit(Object.fromEntries(blocks.map((b) => [b.id, b.version])))
      return true
    },
    unseen(blocks: Versioned[]): Unseen[] {
      return unseenBlocks(blocks, seen())
    },
    // Marks the named blocks (or all of them) as seen at their current version.
    markSeen(blocks: Versioned[], ids?: string[]): void {
      const current = seen() ?? {}
      const next: Seen = { ...current }
      for (const b of blocks) if (!ids || ids.includes(b.id)) next[b.id] = b.version
      commit(next)
    },
  }
}

const registry = new Map<string, SeenState>()

// One seen-state per workstream for the life of the page, shared by its blocks and the Home list.
export function seenFor(workstream: string): SeenState {
  let state = registry.get(workstream)
  if (!state) {
    state = createSeen(workstream)
    registry.set(workstream, state)
  }
  return state
}

// Test seam: forget the in-memory instances, as a reload would.
export function forgetSeen() {
  registry.clear()
}

// The unseen blocks of a workstream, live: the list the attention navigator (C18) will read.
export function useUnseen(workstream: string, blocks: () => Versioned[]): () => Unseen[] {
  const state = seenFor(workstream)
  return () => state.unseen(blocks())
}

function defaultStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage
}
