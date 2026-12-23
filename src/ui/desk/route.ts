// Which page the address names, and moving there. On the phone layout every link is a page load.
// The desk turns on in-place moves, so the list stays where it is while the middle changes.
import { createSignal } from "solid-js"

const [address, setAddress] = createSignal(0)
let inPlace = false
let leaveTo: (id: string) => string = () => "/"

export const pageHref = (id: string) => `/w/${encodeURIComponent(id)}`

export function routeId(path = location.pathname): string | null {
  const match = /^\/w\/([^/]+)\/?$/.exec(path)
  return match ? decodeURIComponent(match[1] ?? "") : null
}

// The open page's id, following moves made in place and the browser's back and forward.
export function openId(): string | null {
  address()
  return routeId()
}

// Re-run on every move.
export const moved = address
export const movesInPlace = () => inPlace

export function goTo(href: string): void {
  if (!inPlace) return void location.assign(href)
  history.pushState(null, "", href)
  setAddress((n) => n + 1)
  window.scrollTo?.(0, 0)
}

// Where a page goes when it is put away.
export const leaving = (id: string) => leaveTo(id)

export function watchHistory(): () => void {
  const pop = () => setAddress((n) => n + 1)
  window.addEventListener("popstate", pop)
  return () => window.removeEventListener("popstate", pop)
}

// Home and pages are moved to in place; an earlier version, Settings and other sites load.
function inApp(a: HTMLAnchorElement): boolean {
  if (a.target || a.hasAttribute("download") || a.origin !== location.origin) return false
  const url = new URL(a.href)
  if (url.searchParams.has("archive")) return false
  // A # link within the same page is the browser's own.
  if (url.hash && url.pathname === location.pathname) return false
  return url.pathname === "/" || routeId(url.pathname) !== null
}

export function moveInPlace(afterLeaving: (id: string) => string): () => void {
  const click = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0) return
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element | null)?.closest?.("a")
    if (!a?.getAttribute("href") || !inApp(a as HTMLAnchorElement)) return
    e.preventDefault()
    goTo((a as HTMLAnchorElement).href)
  }
  inPlace = true
  leaveTo = afterLeaving
  // On the window, so the page's own handlers have had their say first.
  window.addEventListener("click", click)
  return () => {
    inPlace = false
    window.removeEventListener("click", click)
  }
}
