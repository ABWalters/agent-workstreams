// The one queue for every transient notice (the Sent toast, undelivered, dropped drafts). One shows
// at a time; the rest wait in order. Module state, so any part of the page can announce.
import { createSignal } from "solid-js"

export type NoticeAction = { label: string; href?: string; run?: () => void }
export type Notice = { id: number; text: string; ms: number; actions: NoticeAction[] }

const [queue, setQueue] = createSignal<Notice[]>([])
let nextId = 1

export const current = (): Notice | null => queue()[0] ?? null
export const queued = (): number => queue().length - 1

export function notify(input: Omit<Notice, "id">): number {
  const id = nextId++
  setQueue((q) => [...q, { ...input, id }])
  return id
}

export function dismiss(id: number): void {
  setQueue((q) => q.filter((n) => n.id !== id))
}

// Test seam: an empty queue.
export function clearNotices(): void {
  setQueue([])
}
