// A bottom sheet for a phone: a scrim over the page and a panel that sits on the visual viewport,
// so the on-screen keyboard lifts it instead of covering it. The page behind does not scroll.
import { onCleanup, onMount, type ParentProps } from "solid-js"
import { keyboardInset } from "../viewport.ts"

export function Sheet(
  props: ParentProps<{
    label: string
    onClose: () => void
    // Whether a tap on the scrim closes it. A sheet holding typed text keeps it open.
    scrimCloses?: boolean
  }>,
) {
  const kb = keyboardInset()
  onMount(() => {
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose()
    }
    document.addEventListener("keydown", onKey)
    onCleanup(() => {
      root.style.overflow = before
      document.removeEventListener("keydown", onKey)
    })
  })
  return (
    <div class="fixed inset-0 z-40" data-sheet>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the scrim is a pointer shortcut; the sheet has its own close button and Escape */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the sheet */}
      <div
        class="absolute inset-0 bg-scrim"
        onClick={() => {
          if (props.scrimCloses !== false) props.onClose()
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
        class={`sheet absolute inset-x-0 flex flex-col overflow-y-auto rounded-t-lg border-t border-border bg-card px-4 pt-1.5 shadow-float ${kb() > 0 ? "kb-open" : ""}`}
        style={{ bottom: `${kb()}px` }}
      >
        <div
          class="mx-auto mb-1 h-1.5 w-9 shrink-0 rounded-pill bg-border-strong"
          aria-hidden="true"
        />
        {props.children}
      </div>
    </div>
  )
}
