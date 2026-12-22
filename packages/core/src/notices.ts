// The one queue for every transient notice, such as drafts dropped with a removed block. One shows
// at a time for NOTICE_MS, and the rest wait in order. Inline errors and persistent states (the
// Sent card, a Finished card) are not notices.
import { createStore } from "./store.ts"

// The one hold time for every notice. Hover or focus holds it; Escape dismisses it.
export const NOTICE_MS = 6000

export type NoticeAction = { label: string; run: () => void }
// An `undo` notice replaces any other one and is shown at once, so Undo always belongs to the
// last action. Its time is not held: the hub tells the agent right after it.
export type Notice = { id: number; text: string; action?: NoticeAction; undo?: boolean }

export type Notices = ReturnType<typeof createNotices>

export function createNotices() {
  const queue = createStore<Notice[]>([])
  let nextId = 1
  return {
    getSnapshot: queue.getSnapshot,
    subscribe: queue.subscribe,
    notify(input: Omit<Notice, "id">): number {
      const id = nextId++
      const q = queue.getSnapshot()
      queue.set(
        input.undo ? [{ ...input, id }, ...q.filter((n) => !n.undo)] : [...q, { ...input, id }],
      )
      return id
    },
    dismiss(id: number): void {
      queue.set(queue.getSnapshot().filter((n) => n.id !== id))
    },
    clear(): void {
      queue.set([])
    },
  }
}
