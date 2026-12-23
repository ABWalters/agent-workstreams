// What the To picker shows: sessions grouped by project folder, the recent ones first, a gone
// session kept in its group (greyed, not selectable). Pure, so a test reads it without rendering.
import type { KnownSession, PageSession } from "@status-hub/contract"

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function agoText(iso: string | null, now: number): string {
  if (!iso) return "not seen"
  const age = Math.max(0, now - Date.parse(iso))
  if (age < MINUTE) return "seen just now"
  if (age < HOUR) return `seen ${Math.floor(age / MINUTE)} min ago`
  if (age < DAY) return `seen ${Math.floor(age / HOUR)} h ago`
  return `seen ${Math.floor(age / DAY)} d ago`
}

export const selectable = (s: KnownSession) => s.status !== "gone"

export type Group = { name: string; sessions: KnownSession[] }

const RECENT = 3

// `recent` holds the latest sessions that can still be chosen; `groups` is every session by project,
// matches only when `query` is set. The project name is the folder's last part.
export function arrange(
  sessions: KnownSession[],
  query: string,
): { recent: KnownSession[]; groups: Group[] } {
  const q = query.trim().toLowerCase()
  const matches = q
    ? sessions.filter((s) => `${s.title} ${s.project} ${s.directory}`.toLowerCase().includes(q))
    : sessions
  const byProject = new Map<string, KnownSession[]>()
  for (const s of matches) byProject.set(s.project, [...(byProject.get(s.project) ?? []), s])
  const groups = [...byProject]
    .map(([name, list]) => ({ name, sessions: list }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { recent: q ? [] : matches.filter(selectable).slice(0, RECENT), groups }
}

// The page header's line naming the session a workstream belongs to.
export function sessionLine(session: PageSession | null): string {
  if (!session) return "No session"
  const state = { online: "", gone: "ended", unknown: "status unknown" }[session.status]
  return [session.title, session.project, state].filter(Boolean).join(" · ")
}
