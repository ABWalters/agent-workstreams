// Marks what is on screen as read once the core's pause has ended, as the web page does.
import { createReadPause, type PageController, type ReadTarget } from "@threadwrangler/core"
import { useCallback, useEffect, useRef } from "react"
import { AppState, type ViewInstance } from "react-native"

const TICK_MS = 200

type Watched = { ids: string[]; target: ViewInstance; words: number; box?: ReadTarget["box"] }

export function useReading(
  page: PageController,
  frame: { current: ViewInstance | null },
  // True while something lies over the page.
  covered: boolean,
) {
  const watched = useRef(new Set<Watched>())
  const hidden = useRef(covered)
  hidden.current = covered
  const watch = useCallback((ids: string[], target: ViewInstance, words: number) => {
    const entry: Watched = { ids, target, words }
    watched.current.add(entry)
    return () => {
      watched.current.delete(entry)
    }
  }, [])
  useEffect(() => {
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") page.changes.shown()
      else page.changes.hidden()
    })
    const pause = createReadPause()
    let view: ReadTarget["box"] | null = null
    const tick = setInterval(() => {
      if (AppState.currentState !== "active" || hidden.current) return
      const { marks } = page.changes.getSnapshot()
      const held = page.changes.held()
      const targets: ReadTarget[] = []
      for (const entry of watched.current) {
        // The boxes of the last tick: a measure answers a moment after it is asked.
        const { box } = entry
        for (const id of entry.ids) {
          const mark = marks[id]
          if (!box || !view || !mark || mark.read) continue
          if (held.has(id)) {
            if (box.bottom < view.top || box.top > view.bottom) page.changes.release(id)
          } else targets.push({ id, version: mark.version, box, words: entry.words })
        }
        entry.target.measureInWindow((_x, y, _w, height) => {
          entry.box = { top: y, bottom: y + height }
        })
      }
      frame.current?.measureInWindow((_x, y, _w, height) => {
        view = { top: y, bottom: y + height }
      })
      if (!view) return
      const done = pause(targets, view, TICK_MS)
      if (done.length > 0) page.changes.read(done)
    }, TICK_MS)
    return () => {
      app.remove()
      clearInterval(tick)
    }
  }, [page, frame])
  return watch
}
