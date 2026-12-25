// Which thread to go to next (C-next): the first in the queue (queue.ts) that is not on screen. Pure, so Home, the page's toast,
// the Dock link and the D1 panel all pick the same one.
import type { HomeEntry } from "@threadwrangler/contract"
import { queueOrder } from "./queue.ts"
import { entryKey } from "./servers.ts"

// `needs` counts the items waiting on you there (0 when it is blocked rather than asking); `question`
// is the first of them, or null.
// `server` names it where the entries come from several.
export type NextThread = {
  id: string
  server?: string
  title: string
  needs: number
  question: string | null
}

export function nextThread(
  entries: (HomeEntry & { server?: string })[],
  sessions: string[],
  // The page on screen, by its entry's key: the id, or server and id.
  current: string,
): NextThread | null {
  const found = queueOrder(entries, sessions).find((e) => entryKey(e) !== current)
  if (!found) return null
  return {
    id: found.thread.id,
    ...(found.server ? { server: found.server } : {}),
    title: found.thread.title,
    needs: found.needsYou,
    question: found.question,
  }
}

export const nextHref = (next: NextThread) => `/thread/${encodeURIComponent(next.id)}`
