// The web page's change marks: the core's store as signals, with what is on screen marked read.
import type { PageChanges } from "@threadwrangler/contract"
import { createChanges as createStore, type Mark } from "@threadwrangler/core"
import { type Accessor, createComputed, createSignal, onCleanup } from "solid-js"
import { postReads } from "./api.ts"
import { watchReading } from "./reading.ts"

export { BADGE_MS, FADE_MS, type Mark } from "@threadwrangler/core"

export function createChanges(
  thread: string,
  server: Accessor<PageChanges | undefined>,
  covered: () => boolean,
) {
  const core = createStore((request) => postReads(thread, request))
  const [snapshot, setSnapshot] = createSignal(core.getSnapshot())
  onCleanup(core.subscribe(() => setSnapshot(core.getSnapshot())))
  createComputed(() => core.server(server()))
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
    core.dispose()
  })

  return {
    marks,
    unread,
    newPage: () => snapshot().newPage,
    read: core.read,
    markUnread: core.markUnread,
    readAll: core.readAll,
    open: core.open,
  }
}

export type Changes = ReturnType<typeof createChanges>
