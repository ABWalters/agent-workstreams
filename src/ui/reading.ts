// Watches what is on screen and marks it read once the core's pause has ended (read-pause.ts).
import { createReadPause, type ReadTarget } from "@threadwrangler/core"

const TICK_MS = 200
// Anything laid over the page: a sheet, Activity, a menu or the list of changes.
const OVERLAYS = "[data-reader], [data-sheet],[data-activity-scrim],.shelf-scrim,.change-scrim"

export type Watch = {
  unread: () => { id: string; version: number }[]
  // Blocks marked unread by hand wait until they have left the screen once.
  held: () => ReadonlySet<string>
  release: (id: string) => void
  // True while a sheet or list covers the page.
  covered: () => boolean
  read: (ids: string[]) => void
}

export function watchReading(watch: Watch): () => void {
  const pause = createReadPause()
  const tick = setInterval(() => {
    if (document.visibilityState !== "visible" || watch.covered()) return
    if (document.querySelector(OVERLAYS)) return
    const dock = document.querySelector(".dock-box")?.getBoundingClientRect().top
    const view = { top: 0, bottom: Math.min(window.innerHeight, dock || window.innerHeight) }
    const targets = watch.unread().flatMap(({ id, version }): ReadTarget[] => {
      const el = document.querySelector<HTMLElement>(`[data-change~="${id}"]`)
      // A folded block is not on screen, whatever its box says. A changed section that is still
      // closed has not been read, so its block keeps its mark.
      if (!el || el.closest("[inert]") || el.hasAttribute("data-read-hold")) return []
      const box = el.getBoundingClientRect()
      if (watch.held().has(id)) {
        if (box.bottom < view.top || box.top > view.bottom) watch.release(id)
        return []
      }
      return [{ id, version, box, words: (el.textContent ?? "").split(/\s+/).length }]
    })
    const done = pause(targets, view, TICK_MS)
    if (done.length > 0) watch.read(done)
  }, TICK_MS)
  return () => clearInterval(tick)
}
