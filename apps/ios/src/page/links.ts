// Where a link of a native page leads.
import type { FileEntry } from "@threadwrangler/contract"
import { repoPath } from "@threadwrangler/core"
import { move } from "../logic/chrome.ts"
import { canOpenOutside, isHubPage, toUrl } from "../logic/links.ts"

export type Target =
  | { to: "nowhere" }
  | { to: "file"; id: string }
  | { to: "anchor"; id: string }
  | { to: "home" }
  | { to: "page"; id: string }
  | { to: "outside"; url: string }

// `from` is the path of the file the link is written in: relative links are read from there.
export function follow(
  url: string,
  origin: string,
  id: string,
  files: FileEntry[],
  from?: string,
): Target {
  if (url.startsWith("#")) {
    const anchor = url.slice(1)
    try {
      return { to: "anchor", id: decodeURIComponent(anchor) }
    } catch {
      return { to: "anchor", id: anchor }
    }
  }
  const base = from?.slice(0, from.lastIndexOf("/") + 1) ?? ""
  const file = [repoPath(url, base), repoPath(url)]
    .map((path) => files.find((f) => f.path === path))
    .find(Boolean)
  if (file) return { to: "file", id: file.id }
  // Inside a file, a relative link to anything not attached has nowhere to go.
  if (from !== undefined && repoPath(url) !== null) return { to: "nowhere" }
  const current = `/thread/${id}`
  const whole = toUrl(url)?.href ?? (url.startsWith("/") ? `${origin}${url}` : null)
  if (!whole) return { to: "nowhere" }
  if (isHubPage(whole, origin)) {
    const next = move(whole, current)
    return next.to === "stay" ? { to: "nowhere" } : next
  }
  return canOpenOutside(whole) ? { to: "outside", url: whole } : { to: "nowhere" }
}
