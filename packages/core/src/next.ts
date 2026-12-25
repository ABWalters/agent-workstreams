// Which thread to go to next (C-next): the first one that needs you, in Home's Needs-you order,
// honouring the session filter and skipping the page you are on. Pure, so Home, the page's toast,
// the Dock link and the D1 panel all pick the same one.
import { type HomeEntry, needsYou } from "@threadwrangler/contract"
import { filterEntries } from "./session-filter.ts"

// `needs` counts the items waiting on you there (0 when it is blocked rather than asking); `question`
// is the first of them, or null.
export type NextThread = { id: string; title: string; needs: number; question: string | null }

export function nextThread(
  entries: HomeEntry[],
  sessions: string[],
  current: string,
): NextThread | null {
  const found = filterEntries(entries, sessions).find((e) => needsYou(e) && e.thread.id !== current)
  if (!found) return null
  return {
    id: found.thread.id,
    title: found.thread.title,
    needs: found.needsYou,
    question: found.question,
  }
}

export const nextHref = (next: NextThread) => `/thread/${encodeURIComponent(next.id)}`
