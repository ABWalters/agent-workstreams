// The web page's change marks: the page controller's store as signals, with what is on screen
// marked read.
import type { ChangesStore, Mark } from "@threadwrangler/core"
import { createSignal, onCleanup } from "solid-js"
import { watchReading } from "./reading.ts"

export { BADGE_MS, FADE_MS, type Mark } from "@threadwrangler/core"

export function createChanges(core: ChangesStore, covered: () => boolean) {
  const [snapshot, setSnapshot] = createSignal(core.getSnapshot())
  onCleanup(core.subscribe(() => setSnapshot(core.getSnapshot())))
  const marks = (): Record<string, Mark> => snapshot().marks
  const unread = () => snapshot().unread

  const onVisibility = () => {
    if (document.visibilityState === "visible") core.shown()
    else core.hidden()
  }
  document.addEventListener("visibilitychange", onVisibility)
  const stop = watchReading({
    unread: () => unread().map(({ id, version }) => ({ id, version })),
    held: core.held,
    release: core.release,
    covered,
    read: core.read,
  })
  onCleanup(() => {
    stop()
    document.removeEventListener("visibilitychange", onVisibility)
  })

  return {
    marks,
    unread,
    read: core.read,
    markUnread: core.markUnread,
    readAll: core.readAll,
  }
}

export type Changes = ReturnType<typeof createChanges>
