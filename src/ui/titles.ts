// The titles Home has shown, kept for this tab: a page opened from there (a full load) can put its
// title up at once. From a link nothing is known.
import type { HomeResponse } from "@status-hub/contract"

const KEY = "status-hub:titles"

function read(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}")
  } catch {
    return {}
  }
}

export function rememberTitles(home: HomeResponse): void {
  const titles = read()
  for (const { workstream } of home.home) titles[workstream.id] = workstream.title
  try {
    sessionStorage.setItem(KEY, JSON.stringify(titles))
  } catch {}
}

export const knownTitle = (id: string): string | undefined => read()[id]
