// The hub's page inside the app: the native bars replace its own top bar, and its links home or to
// another workstream become native navigation.

import { isWorkstreamId } from "../../../../packages/contract/src/ids.ts"
import { FILTER_KEY } from "../../../../packages/core/src/session-filter.ts"
import { toUrl } from "./links.ts"

const HIDDEN = [
  '.top-bar,.activity-dot,.page-column>a[href="/"]{display:none!important}',
  // For a hub whose page does not make room for the keyboard itself.
  ".page-single>.page-column{padding-bottom:var(--kb,0px)}",
].join("")

export const hideChrome = `(function () {
  var add = function () {
    if (document.getElementById("native-chrome")) return
    var style = document.createElement("style")
    style.id = "native-chrome"
    style.textContent = ${JSON.stringify(HIDDEN)}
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

// The page's own ⋯ goes while the app's bar has that menu, and comes back when it does not.
export const pageMenuScript = (native: boolean) => `(function () {
  var id = "native-menu"
  var style = document.getElementById(id)
  if (!${native}) return style && style.remove()
  if (style) return
  style = document.createElement("style")
  style.id = id
  style.textContent = ".shelf-title-more{display:none!important}"
  document.documentElement.appendChild(style)
})(); true;`

export type Move = { to: "stay" } | { to: "home" } | { to: "page"; id: string }

// Where a link in the page leads. A pushed notice's address (/p/...) redirects, so that stays.
export function move(url: string, current: string): Move {
  const target = toUrl(url)
  if (!target) return { to: "stay" }
  if (target.pathname === current) return { to: "stay" }
  if (target.pathname === "/") return { to: "home" }
  // Not yet known which workstream a notice leads to.
  if (current.startsWith("/p/")) return { to: "stay" }
  const id = /^\/w\/([^/]+)\/?$/.exec(target.pathname)?.[1]
  return id && isWorkstreamId(id) ? { to: "page", id } : { to: "stay" }
}
