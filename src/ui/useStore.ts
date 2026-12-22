// A core store as a Solid accessor.
import type { Store } from "@status-hub/core"
import { createSignal, onCleanup } from "solid-js"

export function useStore<T>(store: Store<T>): () => T {
  const [value, setValue] = createSignal(store.getSnapshot())
  onCleanup(store.subscribe(() => setValue(() => store.getSnapshot())))
  return value
}
