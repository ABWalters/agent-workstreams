// The shape every controller exposes to a view layer: a snapshot that stays the same object until
// something changes, and a subscription (Solid signals and React's useSyncExternalStore both fit).
export type Store<T> = {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next: T) {
      if (next === value) return
      value = next
      for (const listener of [...listeners]) listener()
    },
  }
}
