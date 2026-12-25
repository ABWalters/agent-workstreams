// The popover under a piece of a block: its comments, its pending comments and the box. It sits in
// the block, so it moves with the page; only the arrow and the offset are worked out.
import { createSignal, type JSX, onCleanup, onMount } from "solid-js"

const WIDTH = 400
const GAP = 10

type At = { top: number; left: number; width: number; arrow: number }

export function CommentPopover(props: {
  label: string
  // What it points at, and the block it is positioned in.
  target: () => Element | Range | null
  root: () => HTMLElement
  // The column it stays within: the root reaches into the gutter.
  column: () => HTMLElement
  onClose: () => void
  children: JSX.Element
}) {
  let box!: HTMLDivElement
  const [at, setAt] = createSignal<At>({ top: 0, left: 0, width: WIDTH, arrow: 24 })
  const place = () => {
    const root = props.root().getBoundingClientRect()
    const to = (props.target() ?? props.root()).getBoundingClientRect()
    const column = props.column().getBoundingClientRect()
    const width = Math.min(WIDTH, column.width || WIDTH)
    const start = column.left - root.left
    const mid = to.left + to.width / 2 - root.left
    const left = Math.min(
      Math.max(start, mid - width / 2),
      start + Math.max(0, column.width - width),
    )
    const arrow = Math.min(Math.max(20, mid - left), width - 20)
    setAt({ top: to.bottom - root.top + GAP, left, width, arrow })
  }
  // Keeps the whole popover on screen, above the keyboard, without losing what it points at.
  const reveal = () => {
    const room = window.visualViewport?.height ?? window.innerHeight
    const over = box.getBoundingClientRect().bottom - (room - GAP)
    const to = (props.target() ?? props.root()).getBoundingClientRect()
    if (over > 0) window.scrollBy?.({ top: Math.min(over, Math.max(0, to.top - 72)) })
  }
  onMount(() => {
    place()
    queueMicrotask(() => {
      place()
      reveal()
    })
    const again = () => {
      place()
      reveal()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose()
    }
    const onDown = (e: Event) => {
      const el = e.target as Element
      // Taps inside a block are the block's to decide.
      if (el.closest?.("[data-block], [data-popover], [role=dialog], [role=menu]")) return
      props.onClose()
    }
    window.addEventListener("resize", place)
    window.visualViewport?.addEventListener("resize", again)
    document.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onDown)
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null
    watch?.observe(props.root())
    onCleanup(() => {
      window.removeEventListener("resize", place)
      window.visualViewport?.removeEventListener("resize", again)
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("pointerdown", onDown)
      watch?.disconnect()
    })
  })
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={props.label}
      data-popover
      data-notes
      class="comment-popover absolute z-30 rounded-lg border border-border-strong bg-card text-body shadow-float"
      style={{ top: `${at().top}px`, left: `${at().left}px`, width: `${at().width}px` }}
    >
      <span aria-hidden="true" class="comment-arrow" style={{ left: `${at().arrow}px` }} />
      <div class="comment-scroll divide-y divide-border overflow-y-auto overscroll-contain rounded-lg">
        {props.children}
      </div>
    </div>
  )
}
