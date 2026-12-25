// What a page says of itself to the composer over it: the web page in the app's web view, and the
// app's own native page.
import type { PageState, SentSend } from "@threadwrangler/contract"
import { onlyNoListener, onlyUnread, replied } from "@threadwrangler/contract"
import type { Counts } from "./draft-shapes.ts"
import type { NextThread } from "./next.ts"

export function pageState(page: {
  counts: Counts
  sends: SentSend[]
  finished: boolean
  open: number
  clear: boolean
  next: NextThread | null
  // The page needs the whole screen: a field of its own is focused, or a sheet is open.
  hidden: boolean
  uploading: boolean
}): PageState {
  const { reply: _, ...counts } = page.counts
  return {
    hidden: page.hidden,
    finished: page.finished,
    open: page.open,
    clear: page.clear,
    counts,
    uploading: page.uploading,
    held: null,
    undelivered: page.sends.filter((s) => s.state === "undelivered" || s.unread).map((s) => s.id),
    ...(onlyUnread(page.sends) ? { unread: true } : {}),
    ...(onlyNoListener(page.sends) ? { listenerless: true } : {}),
    sent: replied(page.sends),
    next: page.next,
  }
}
