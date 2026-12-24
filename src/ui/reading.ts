// When a block counts as read: its end has stayed in view, above the reply box, for 2 to 6 seconds
// by its length. A block taller than the screen needs only its end; a shorter one must have shown
// its start too. Leaving the position starts the pause again; a hidden app just waits.
export const MIN_READ_MS = 2000
export const MAX_READ_MS = 6000
const MS_PER_WORD = 85
const TICK_MS = 200
// Anything laid over the page: a sheet, Activity, a menu or the list of changes.
const OVERLAYS = "[data-reader], [data-sheet],[data-activity-scrim],.shelf-scrim,.change-scrim"

export function readMs(words: number): number {
  return Math.min(MAX_READ_MS, Math.max(MIN_READ_MS, words * MS_PER_WORD))
}

export type Box = { top: number; bottom: number }

export function inPosition(box: Box, view: Box, startSeen: boolean): boolean {
  const height = box.bottom - box.top
  if (height <= 0 || box.bottom > view.bottom || box.bottom < view.top + 24) return false
  return startSeen || box.top >= view.top || height > view.bottom - view.top
}

export type Target = { id: string; version?: number; box: Box; words: number }

// Feeds it what is unread and on screen; it names the blocks whose pause has ended.
export function createPause() {
  const elapsed = new Map<string, number>()
  const started = new Set<string>()
  return (targets: Target[], view: Box, ms: number): string[] =>
    targets.flatMap(({ id, version, box, words }) => {
      // A new version of a block is new text: its pause starts again.
      const key = `${id}@${version}`
      if (box.bottom > box.top && box.top >= view.top && box.top < view.bottom) started.add(key)
      const time = inPosition(box, view, started.has(key)) ? (elapsed.get(key) ?? 0) + ms : 0
      elapsed.set(key, time)
      if (time < readMs(words)) return []
      elapsed.delete(key)
      return [id]
    })
}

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
  const pause = createPause()
  const tick = setInterval(() => {
    if (document.visibilityState !== "visible" || watch.covered()) return
    if (document.querySelector(OVERLAYS)) return
    const dock = document.querySelector(".dock-box")?.getBoundingClientRect().top
    const view = { top: 0, bottom: Math.min(window.innerHeight, dock || window.innerHeight) }
    const targets = watch.unread().flatMap(({ id, version }): Target[] => {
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
