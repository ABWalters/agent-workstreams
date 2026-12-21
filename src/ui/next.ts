// Which workstream to go to next (C-next): the first one that needs you, in Home's Needs-you order,
// honouring the session filter and skipping the page you are on. Pure, so Home, the page's toast,
// the Dock link and the D1 panel all pick the same one.
import type { HomeEntry } from "../shared/types.ts"
import { needsYou } from "../shared/types.ts"
import { filterEntries } from "./sessionFilter.ts"

// `needs` counts the items waiting on you there (0 when it is blocked rather than asking); `question`
// is the first of them, or null.
export type NextWorkstream = { id: string; title: string; needs: number; question: string | null }

export function nextWorkstream(
  entries: HomeEntry[],
  sessions: string[],
  current: string,
): NextWorkstream | null {
  const found = filterEntries(entries, sessions).find(
    (e) => needsYou(e) && e.workstream.id !== current,
  )
  if (!found) return null
  return {
    id: found.workstream.id,
    title: found.workstream.title,
    needs: found.needsYou,
    question: found.question,
  }
}

export const nextHref = (next: NextWorkstream) => `/w/${encodeURIComponent(next.id)}`
