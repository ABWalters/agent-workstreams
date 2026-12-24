// Links and jumps into a closed section open it, and any section around it, before scrolling there.
export const OPEN_SECTION = "threadwrangler:open-section"

export function revealElement(id: string): void {
  const el = id ? document.getElementById(id) : null
  if (!el?.closest("[data-section-body]")) return
  el.dispatchEvent(new window.CustomEvent(OPEN_SECTION, { bubbles: true }))
  el.scrollIntoView?.({ block: "start" })
}

const idOf = (hash: string) => {
  try {
    return decodeURIComponent(hash.slice(1))
  } catch {
    return hash.slice(1)
  }
}

export function watchAnchors(): () => void {
  const onHash = () => revealElement(idOf(location.hash))
  // The same # link clicked twice fires no hashchange.
  const onClick = (e: Event) => {
    const href = (e.target as Element | null)?.closest?.('a[href^="#"]')?.getAttribute("href")
    if (href) revealElement(idOf(href))
  }
  window.addEventListener("hashchange", onHash)
  document.addEventListener("click", onClick)
  return () => {
    window.removeEventListener("hashchange", onHash)
    document.removeEventListener("click", onClick)
  }
}
