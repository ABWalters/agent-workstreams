// The snackbar of a send: "Sent", a ring that runs down while the hub holds it, and Undo. It takes
// the notice's place while it has something to say. Z undoes, Escape or a swipe puts it away.
import { type Pill, shortcutTarget } from "@status-hub/core"
import { createEffect, createSignal, on, onCleanup, onMount, Show } from "solid-js"
import { tray } from "../platform.ts"
import { openWorkstream, resume, undoSend } from "../sends.ts"
import { Ring } from "./Ring.tsx"

// How far a swipe travels before the pill goes.
const SWIPE = 40

export function createSendPill(here: () => string | null) {
  const [pill, setPill] = createSignal<Pill | null>(null)
  const read = () => setPill(tray.pill(here()))
  onMount(() => {
    const back = () => {
      if (document.visibilityState !== "hidden") {
        resume()
        read()
      }
    }
    back()
    const off = tray.subscribe(read)
    const tick = setInterval(read, 200)
    window.addEventListener("online", back)
    window.addEventListener("pageshow", back)
    document.addEventListener("visibilitychange", back)
    onCleanup(() => {
      off()
      clearInterval(tick)
      window.removeEventListener("online", back)
      window.removeEventListener("pageshow", back)
      document.removeEventListener("visibilitychange", back)
    })
  })
  return pill
}

export function SendPill(props: {
  pill: Pill
  here: string | null
  // Around the Undo, so the page can put the scroll back.
  onUndone?: (id: string) => void
}) {
  const undo = async () => {
    const pill = props.pill
    await undoSend(pill, props.here)
    props.onUndone?.(pill.id)
  }
  const act = () => {
    const { action, entry } = props.pill
    if (action === "Undo") void undo()
    else if (entry.workstream) openWorkstream(entry.workstream)
  }
  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === "Escape") tray.hide(props.pill.id)
      else if (e.key === "z" && props.pill.action === "Undo" && !shortcutTarget(e.target)) {
        e.preventDefault()
        void undo()
      }
    }
    document.addEventListener("keydown", key)
    onCleanup(() => document.removeEventListener("keydown", key))
  })
  // Said once for each thing the pill says, not as the ring runs.
  const [said, setSaid] = createSignal("")
  createEffect(
    on(
      () => `${props.pill.id} ${props.pill.text}`,
      () => {
        const { text, action, left } = props.pill
        const wait = action === "Undo" ? `. Undo for ${Math.ceil(left / 1000)} seconds.` : ""
        setSaid(`${text}${wait}`)
      },
    ),
  )
  let from: number | null = null
  return (
    <div
      data-send
      class="snackbar-enter pointer-events-auto inline-flex min-h-13 max-w-full touch-pan-y items-center gap-2.5 rounded-pill bg-overlay py-1 pl-3 pr-1 text-ui text-overlay-foreground shadow-float"
      classList={{ "pr-5": !props.pill.action }}
      onPointerDown={(e) => (from = e.clientX)}
      onPointerUp={(e) => {
        if (from !== null && Math.abs(e.clientX - from) > SWIPE) tray.hide(props.pill.id)
        from = null
      }}
    >
      <span class="sr-only" role="status" aria-live="polite">
        {said()}
      </span>
      <Ring
        key={`${props.pill.id} ${props.pill.entry.until}`}
        left={props.pill.left}
        ms={props.pill.ms}
        bad={props.pill.bad}
      />
      <span class="min-w-0 truncate" aria-hidden="true">
        {props.pill.text}
      </span>
      <Show when={props.pill.action}>
        <button
          type="button"
          // The keyboard stays open and the cursor in its box.
          onPointerDown={(e) => {
            e.preventDefault()
            e.stopPropagation()
          }}
          onClick={act}
          class="inline-flex min-h-11 shrink-0 items-center rounded-pill bg-overlay-muted px-4.5 font-semibold text-overlay-foreground"
        >
          {props.pill.action}
        </button>
      </Show>
    </div>
  )
}
