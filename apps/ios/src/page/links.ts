// Where a link of a native page leads.
import type { FileEntry } from "@threadwrangler/contract"
import { repoPath } from "@threadwrangler/core"
import { move } from "../logic/chrome.ts"
import { canOpenOutside, isHubPage, toUrl } from "../logic/links.ts"

export type Target =
  | { to: "nowhere" }
  | { to: "web" }
  | { to: "home" }
  | { to: "page"; id: string }
  | { to: "outside"; url: string }

export function follow(url: string, origin: string, id: string, files: FileEntry[]): Target {
  // An anchor stays where it is; the native page has no headings to jump to yet.
  if (url.startsWith("#")) return { to: "nowhere" }
  // Attached files are read in the web page.
  const path = repoPath(url)
  if (path && files.some((f) => f.path === path)) return { to: "web" }
  const current = `/thread/${id}`
  const whole = toUrl(url)?.href ?? (url.startsWith("/") ? `${origin}${url}` : null)
  if (!whole) return { to: "nowhere" }
  if (isHubPage(whole, origin)) {
    const next = move(whole, current)
    return next.to === "stay" ? { to: "nowhere" } : next
  }
  return canOpenOutside(whole) ? { to: "outside", url: whole } : { to: "nowhere" }
}
