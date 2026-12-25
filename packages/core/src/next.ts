// Which thread to go to next (C-next): the first one that needs you, in Home's Needs-you order,
// honouring the session filter and skipping the page you are on. Pure, so Home, the page's toast,
// the Dock link and the D1 panel all pick the same one.
import { type HomeEntry, needsYou } from "@threadwrangler/contract"
import { entryKey } from "./servers.ts"
import { filterEntries } from "./session-filter.ts"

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
  const found = filterEntries(entries, sessions).find((e) => needsYou(e) && entryKey(e) !== current)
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
