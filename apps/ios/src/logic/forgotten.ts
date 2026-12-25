// Removed servers that could not be told to stop notifying: kept and tried again.
import type { StoragePort } from "@threadwrangler/core"

const KEY = "unregister"

export function createForgotten(
  storage: StoragePort,
  // False when the server could not be told.
  unregister: (origin: string) => Promise<boolean>,
) {
  const owed = (): string[] => {
    try {
      return JSON.parse(storage.get(KEY) ?? "[]") as string[]
    } catch {
      return []
    }
  }
  const settle = (origin: string, done: boolean) => {
    const others = owed().filter((o) => o !== origin)
    storage.set(KEY, JSON.stringify(done ? others : [...others, origin]))
  }
  return {
    async forget(origin: string) {
      settle(origin, await unregister(origin))
    },
    // `saved` are servers added again since: they are wanted.
    async retry(saved: string[]) {
      for (const origin of owed()) {
        if (saved.includes(origin) || (await unregister(origin))) settle(origin, true)
      }
    },
  }
}
