// Which file the reader shows, kept in the address (#file-…) so a file can be linked and reloaded,
// and Back closes it. Opening remembers where the page was; closing returns there.
import { createEffect, createSignal, on, onCleanup, onMount } from "solid-js"
import { fileHash, fileOfHash } from "./words.ts"

export function createFileAddress() {
  const [file, setFile] = createSignal(fileOfHash(location.hash))
  const sync = () => setFile(fileOfHash(location.hash))
  onMount(() => {
    window.addEventListener("popstate", sync)
    window.addEventListener("hashchange", sync)
    onCleanup(() => {
      window.removeEventListener("popstate", sync)
      window.removeEventListener("hashchange", sync)
    })
  })
  const open = (id: string) => {
    if (file()) history.replaceState(history.state, "", fileHash(id))
    else history.pushState({ reader: true }, "", fileHash(id))
    setFile(id)
  }
  const close = () => {
    if ((history.state as { reader?: boolean } | null)?.reader) return history.back()
    history.replaceState(null, "", location.pathname + location.search)
    setFile(null)
  }

  // Hiding the app loses scroll positions, its own and the window's: keep them.
  let kept: [Element | Window, number][] = []
  let last: string | null = null
  createEffect(
    on(file, (now) => {
      const root = document.documentElement
      if (now && !last) {
        const inner = [...document.querySelectorAll("#app, #app *")].filter((e) => e.scrollTop > 0)
        kept = [window as Window, ...inner].map((e) => [
          e,
          e === window ? window.scrollY : (e as Element).scrollTop,
        ])
        root.classList.add("reading-file")
      }
      if (now) window.scrollTo?.(0, 0)
      if (!now && last) {
        const row = last
        root.classList.remove("reading-file")
        queueMicrotask(() => {
          for (const [e, top] of kept) {
            if (e === window) window.scrollTo?.(0, top)
            else (e as Element).scrollTop = top
          }
          const marker = document.querySelector<HTMLElement>(`#app [data-file-row="${row}"]`)
          marker?.focus({ preventScroll: true })
        })
      }
      last = now
    }),
  )
  onCleanup(() => document.documentElement.classList.remove("reading-file"))
  return { file, open, close }
}
