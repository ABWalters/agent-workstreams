// The titles Home has shown, kept for this tab: a page opened from there (a full load) can put its
// title up at once. From a link nothing is known.
import type { HomeResponse } from "@threadwrangler/contract"

const KEY = "threadwrangler:titles"

function read(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}")
  } catch {
    return {}
  }
}

export function rememberTitles(home: HomeResponse): void {
  const titles = read()
  for (const { thread } of home.home) titles[thread.id] = thread.title
  try {
    sessionStorage.setItem(KEY, JSON.stringify(titles))
  } catch {}
}

export const knownTitle = (id: string): string | undefined => read()[id]
