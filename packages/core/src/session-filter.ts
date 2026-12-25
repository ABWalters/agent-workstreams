// Home's session filter, as plain functions: which main chats' threads Home shows. A filter in
// the URL (?sessions=a,b) wins when it is present, even if empty; otherwise the last choice is read
// from storage. Threads with no owning session are shown only without a filter.
import type { HomeEntry, SessionSummary } from "@threadwrangler/contract"
import type { StoragePort } from "./ports.ts"

export const FILTER_KEY = "threadwrangler:home-sessions"

// The sessions named in the URL, or null when the URL carries no filter at all.
export function sessionsFromUrl(search: string): string[] | null {
  const raw = new URLSearchParams(search).get("sessions")
  if (raw === null) return null
  return unique(raw.split(",").map((s) => s.trim()))
}

// The filter on load: the URL's when it has one, else the last choice remembered on this browser.
export function initialSessions(search: string, storage: StoragePort): string[] {
  const fromUrl = sessionsFromUrl(search)
  if (fromUrl !== null) return fromUrl
  try {
    const raw = storage.get(FILTER_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? unique(parsed.filter((s) => typeof s === "string")) : []
  } catch {
    return []
  }
}

// The query string that names these sessions. No sessions means no parameter.
export function searchWith(search: string, sessions: string[]): string {
  const params = new URLSearchParams(search)
  if (sessions.length === 0) params.delete("sessions")
  else params.set("sessions", sessions.join(","))
  const text = params.toString()
  return text ? `?${text}` : ""
}

export function inSessions(entry: HomeEntry, sessions: string[]): boolean {
  if (sessions.length === 0) return true
  const owner = entry.thread.owner
  return owner !== null && sessions.includes(owner)
}

export function filterEntries<T extends HomeEntry>(entries: T[], sessions: string[]): T[] {
  return entries.filter((e) => inSessions(e, sessions))
}

// The last path segment of a directory: "/home/user/dev/trail-notes" reads as "trail-notes".
export function toggleSession(picked: string[], id: string): string[] {
  return picked.includes(id) ? picked.filter((s) => s !== id) : [...picked, id]
}

// The chosen sessions by name; the ones the hub no longer lists are counted together.
export function sessionNames(picked: string[], sessions: SessionSummary[]): string {
  const known = picked.flatMap((id) => sessions.find((s) => s.id === id)?.title ?? [])
  const gone = picked.length - known.length
  const lost = gone ? [`${gone} ${gone === 1 ? "session" : "sessions"} no longer listed`] : []
  return [...known, ...lost].join(", ")
}

export function lastSegment(directory: string): string {
  return directory.split("/").filter(Boolean).at(-1) ?? ""
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((v) => v.length > 0))]
}
