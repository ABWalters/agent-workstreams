// When a block counts as read: its end has stayed in view, above the reply box, for 2 to 6 seconds
// by its length. A block taller than the screen needs only its end; a shorter one must have shown
// its start too. Leaving the position starts the pause again; a hidden app just waits.
export const MIN_READ_MS = 2000
export const MAX_READ_MS = 6000
const MS_PER_WORD = 85
export function readMs(words: number): number {
  return Math.min(MAX_READ_MS, Math.max(MIN_READ_MS, words * MS_PER_WORD))
}

export type ReadBox = { top: number; bottom: number }

export function inPosition(box: ReadBox, view: ReadBox, startSeen: boolean): boolean {
  const height = box.bottom - box.top
  if (height <= 0 || box.bottom > view.bottom || box.bottom < view.top + 24) return false
  return startSeen || box.top >= view.top || height > view.bottom - view.top
}

export type ReadTarget = { id: string; version?: number; box: ReadBox; words: number }

// Feeds it what is unread and on screen; it names the blocks whose pause has ended.
export function createReadPause() {
  const elapsed = new Map<string, number>()
  const started = new Set<string>()
  return (targets: ReadTarget[], view: ReadBox, ms: number): string[] =>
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
