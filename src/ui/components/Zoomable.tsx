// A picture that opens full size: a button on its corner (and a click, with a mouse) shows it over
// the page, where a second press enlarges it to pan around. Escape or the cross closes it. On
// touch a tap on the picture stays the tap that picks it for a comment.
import { createSignal, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { useCoarse } from "../pointer.ts"
import "./code.css"
import "./zoom.css"
import { ToolButton } from "./CodeShell.tsx"

type Size = { width: number; height: number }

export function Zoomable(props: { src: string; alt?: string; class?: string; size?: Size }) {
  const coarse = useCoarse()
  const [open, setOpen] = createSignal(false)
  // Which address has arrived or failed; a change of src starts over.
  const [ended, setEnded] = createSignal<{ src: string; ok: boolean }>()
  const [attempt, setAttempt] = createSignal(1)
  const state = () => {
    const at = ended()
    return at?.src !== props.src ? "loading" : at.ok ? "ready" : "failed"
  }
  return (
    // An SVG may have no width of its own, so its frame cannot shrink to it.
    <div
      class="zoomable"
      data-state={state()}
      data-sized={props.size ? "" : undefined}
      data-fill={/^data:image\/svg|\.svg$/.test(props.src) ? "" : undefined}
    >
      <Show when={attempt()} keyed>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the button is the keyboard's way */}
        <img
          class={`h-auto max-w-full ${props.class ?? ""}`}
          src={props.src}
          alt={props.alt ?? ""}
          width={props.size?.width}
          height={props.size?.height}
          onLoad={() => setEnded({ src: props.src, ok: true })}
          onError={() => setEnded({ src: props.src, ok: false })}
          onClick={() => {
            if (!coarse()) setOpen(true)
          }}
        />
      </Show>
      <Show when={state() === "loading"}>
        <span class="picture-wait" role="status" aria-label="Loading picture">
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="7" />
            <circle class="picture-hand" cx="9" cy="9" r="7" pathLength="100" />
          </svg>
        </span>
      </Show>
      <Show when={state() === "failed"}>
        <span class="picture-failed">
          Couldn't load this picture.
          <button
            type="button"
            onClick={() => {
              setEnded(undefined)
              setAttempt(attempt() + 1)
            }}
          >
            Try again
          </button>
        </span>
      </Show>
      <span class="zoom-open">
        <ToolButton icon="expand" label="View full size" onClick={() => setOpen(true)} />
      </span>
      <Show when={open()}>
        <Portal>
          <Zoom src={props.src} alt={props.alt} onClose={() => setOpen(false)} />
        </Portal>
      </Show>
    </div>
  )
}

function Zoom(props: { src: string; alt?: string; onClose: () => void }) {
  let dialog!: HTMLDialogElement
  const [big, setBig] = createSignal(false)
  onMount(() => {
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && props.onClose()
    document.addEventListener("keydown", onKey)
    dialog.showModal?.()
    onCleanup(() => {
      root.style.overflow = before
      document.removeEventListener("keydown", onKey)
    })
  })
  return (
    <dialog
      ref={dialog}
      class="zoom"
      aria-label={props.alt || "Picture"}
      data-big={big() ? "" : undefined}
      onClose={() => props.onClose()}
    >
      <div class="zoom-tools">
        <ToolButton
          icon={big() ? "zoomOut" : "zoomIn"}
          label={big() ? "Fit to screen" : "Zoom in"}
          onClick={() => setBig(!big())}
        />
        <ToolButton icon="x" label="Close" onClick={() => props.onClose()} />
      </div>
      <div class="zoom-stage">
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the zoom button does the same */}
        <img src={props.src} alt={props.alt ?? ""} onClick={() => setBig(!big())} />
      </div>
    </dialog>
  )
}
