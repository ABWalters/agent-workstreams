// Home's session filter, as plain functions: which main chats' workstreams Home shows. A filter in
// the URL (?sessions=a,b) wins when it is present, even if empty; otherwise the last choice is read
// from localStorage. Workstreams with no owning session are shown only without a filter.
import type { HomeEntry } from "../shared/types.ts"

export const FILTER_KEY = "status-hub:home-sessions"

export function browserStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage
}

// The sessions named in the URL, or null when the URL carries no filter at all.
export function sessionsFromUrl(search: string): string[] | null {
  const raw = new URLSearchParams(search).get("sessions")
  if (raw === null) return null
  return unique(raw.split(",").map((s) => s.trim()))
}

// The filter on load: the URL's when it has one, else the last choice remembered on this browser.
export function initialSessions(search: string, storage: Storage | null): string[] {
  const fromUrl = sessionsFromUrl(search)
  if (fromUrl !== null) return fromUrl
  try {
    const raw = storage?.getItem(FILTER_KEY)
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
  const owner = entry.workstream.owner
  return owner !== null && sessions.includes(owner)
}

export function filterEntries(entries: HomeEntry[], sessions: string[]): HomeEntry[] {
  return entries.filter((e) => inSessions(e, sessions))
}

// The last path segment of a directory: "/home/user/dev/trail-notes" reads as "trail-notes".
export function lastSegment(directory: string): string {
  return directory.split("/").filter(Boolean).at(-1) ?? ""
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter((v) => v.length > 0))]
}
