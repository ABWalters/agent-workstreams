// The hub's page inside the app shows its content only: the app draws the bars, menus and composer,
// and every link to another part of the hub becomes native navigation.

import { isWorkstreamId } from "@status-hub/contract"
import { FILTER_KEY } from "../../../../packages/core/src/session-filter.ts"
import { toUrl } from "./links.ts"

// The web's own chrome, hidden from the first paint, so none of it shows while the page loads.
const HIDDEN = [
  ".top-bar,.activity-dot,.activity-scrim,.activity-card",
  ".shelf-title-more,.dock-box [data-bar]",
  ".web-chrome",
].join(",")

export const hideChrome = `(function () {
  var add = function () {
    if (document.getElementById("native-chrome")) return
    var style = document.createElement("style")
    style.id = "native-chrome"
    style.textContent = ${JSON.stringify(`${HIDDEN}{display:none!important}`)}
    document.documentElement.appendChild(style)
  }
  if (document.documentElement) add()
  document.addEventListener("DOMContentLoaded", add)
})(); true;`

// Gives the page Home's session filter, so its "next workstream" skips what Home hides.
export const filterScript = (saved: string | null) => `(function () {
  try {
    localStorage.setItem(${JSON.stringify(FILTER_KEY)}, ${JSON.stringify(saved || "[]")})
  } catch (e) {}
})(); true;`

export type Move = { to: "stay" } | { to: "home" } | { to: "page"; id: string }

// Where a link in the page leads. Only the page itself stays in the web view (its anchors and
// earlier versions); another workstream is its native screen and anything else of the hub is Home.
// A pushed notice's address (/p/...) redirects to its workstream, which opens the same way.
export function move(url: string, current: string): Move {
  const target = toUrl(url)
  if (!target) return { to: "stay" }
  if (target.pathname === current) return { to: "stay" }
  const id = /^\/w\/([^/]+)\/?$/.exec(target.pathname)?.[1]
  return id && isWorkstreamId(id) ? { to: "page", id } : { to: "home" }
}

// Run before the page loads: the app draws the loader, so the page draws none of its own.
export const shellLoader = "window.workstreamsShellLoader = true; true;"

// The page's full-screen file reader is open (its address says which file). The app then gets out
// of the way: no top bar, and a swipe back closes the file instead of leaving the page.
export const isReading = (url: string) => /#file-[a-f0-9]{12}$/.test(url)
