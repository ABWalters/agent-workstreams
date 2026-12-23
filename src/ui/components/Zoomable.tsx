// A picture that opens full size: a button on its corner (and a click, with a mouse) shows it over
// the page, where a second press enlarges it to pan around. Escape or the cross closes it. On
// touch a tap on the picture stays the tap that picks it for a comment.
import { createSignal, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { useCoarse } from "../pointer.ts"
import "./code.css"
import "./zoom.css"
import { ToolButton } from "./CodeShell.tsx"

export function Zoomable(props: { src: string; alt?: string; class?: string }) {
  const coarse = useCoarse()
  const [open, setOpen] = createSignal(false)
  return (
    // An SVG may have no width of its own, so its frame cannot shrink to it.
    <div class="zoomable" data-fill={/^data:image\/svg|\.svg$/.test(props.src) ? "" : undefined}>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the button is the keyboard's way */}
      <img
        class={`max-w-full ${props.class ?? ""}`}
        src={props.src}
        alt={props.alt ?? ""}
        onClick={() => {
          if (!coarse()) setOpen(true)
        }}
      />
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
