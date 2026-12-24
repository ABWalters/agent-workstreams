// What this browser has seen of each thread's blocks: `{ blockId: versionSeen }`, kept in
// localStorage per thread. A block whose id is not there is New; one whose version is above the
// version seen is Updated. A thread never opened here has no record, so nothing is marked on the
// first visit; the page records what it shows then.
import { createSignal } from "solid-js"

export type Seen = Record<string, number>
export type Versioned = { id: string; version: number }
export type Unseen = { id: string; state: "new" | "updated"; version: number }

const key = (thread: string) => `threadwrangler:seen:${thread}`

export function readSeen(thread: string, storage: Storage | null = defaultStorage()): Seen | null {
  try {
    const raw = storage?.getItem(key(thread))
    return raw ? (JSON.parse(raw) as Seen) : null
  } catch {
    return null
  }
}

export function writeSeen(
  thread: string,
  seen: Seen,
  storage: Storage | null = defaultStorage(),
): void {
  try {
    storage?.setItem(key(thread), JSON.stringify(seen))
  } catch {
    // Storage full or disabled: the marks simply come back on the next load.
  }
}

// The unseen blocks, in page order. No record means the thread was never opened: nothing is new.
export function unseenBlocks(blocks: Versioned[], seen: Seen | null): Unseen[] {
  if (seen === null) return []
  return blocks.flatMap((b): Unseen[] => {
    if (!(b.id in seen)) return [{ id: b.id, state: "new", version: b.version }]
    if (b.version > (seen[b.id] ?? 0)) return [{ id: b.id, state: "updated", version: b.version }]
    return []
  })
}

// The shared seen-state of one thread, reactive for the page and the attention list.
export type SeenState = ReturnType<typeof createSeen>

export function createSeen(thread: string, storage: Storage | null = defaultStorage()) {
  const [seen, setSeen] = createSignal<Seen | null>(readSeen(thread, storage))
  const commit = (next: Seen) => {
    setSeen(next)
    writeSeen(thread, next, storage)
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

// One seen-state per thread for the life of the page, shared by its blocks and the Home list.
export function seenFor(thread: string): SeenState {
  let state = registry.get(thread)
  if (!state) {
    state = createSeen(thread)
    registry.set(thread, state)
  }
  return state
}

// Test seam: forget the in-memory instances, as a reload would.
export function forgetSeen() {
  registry.clear()
}

// The unseen blocks of a thread, live: the list the attention navigator (C18) will read.
export function useUnseen(thread: string, blocks: () => Versioned[]): () => Unseen[] {
  const state = seenFor(thread)
  return () => state.unseen(blocks())
}

function defaultStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage
}
