// The web's keys for "send and open next" (the core's send-next.ts): ⌘↵ or Ctrl+↵ on a page.
import { createSendNext } from "@threadwrangler/core"
import { onCleanup, onMount } from "solid-js"
import { covered } from "./keys.ts"
import { goTo, leaving } from "./route.ts"

export function sendAndNext(id: string, send: () => void): () => void {
  const next = createSendNext({ leaving: () => leaving(id), open: goTo })
  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return
      next.disarm()
      // A dialog or sheet over the page keeps its keys.
      if (!(e.metaKey || e.ctrlKey) || covered()) return
      next.arm()
      // A field sends for itself (Composer).
      if ((e.target as Element | null)?.closest?.("input, textarea, [contenteditable]")) return
      e.preventDefault()
      send()
    }
    window.addEventListener("keydown", key, true)
    window.addEventListener("click", next.disarm, true)
    onCleanup(() => {
      window.removeEventListener("keydown", key, true)
      window.removeEventListener("click", next.disarm, true)
    })
  })
  return next.sent
}
