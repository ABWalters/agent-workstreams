// Saves a moment after the last change, for drafts typed into. `flush` writes at once: before a
// send, and when the client is put away.
import type { StoragePort } from "./ports.ts"

export function debounced(storage: StoragePort, ms = 300) {
  const held = new Map<string, string>()
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = () => {
    clearTimeout(timer)
    for (const [key, value] of held) {
      try {
        storage.set(key, value)
      } catch {
        // Storage full or disabled: the value still lives in memory.
      }
    }
    held.clear()
  }
  return {
    get: (key: string) => held.get(key) ?? storage.get(key),
    set(key: string, value: string) {
      held.set(key, value)
      clearTimeout(timer)
      timer = setTimeout(flush, ms)
    },
    flush,
  }
}
