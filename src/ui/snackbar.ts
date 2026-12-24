// The notice queue (packages/core/src/notices.ts) as Solid accessors. Module state, so any part of
// the page can announce.
import type { Notice } from "@threadwrangler/core"
import { createSignal } from "solid-js"
import { notices } from "./platform.ts"

export { NOTICE_MS, type Notice, type NoticeAction } from "@threadwrangler/core"

const [queue, setQueue] = createSignal<Notice[]>(notices.getSnapshot())
notices.subscribe(() => setQueue(() => notices.getSnapshot()))

export const current = (): Notice | null => queue()[0] ?? null
export const queued = (): number => queue().length - 1

export const notify = notices.notify
export const dismiss = notices.dismiss
// Test seam: an empty queue.
export const clearNotices = notices.clear
