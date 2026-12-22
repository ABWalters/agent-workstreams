// A Home card that can be put away: a swipe (touch or pen) shows Snooze and Archive, and a button
// opens the same choices for a pointer, a keyboard or a screen reader.
import { createEffect, createSignal, onCleanup, type ParentProps, Show } from "solid-js"
import { reducedMotion, type ShelfAction, shelfKey, shelve } from "../shelf.ts"
import { ShelfIcon } from "./ShelfIcon.tsx"
import { ShelfMenu } from "./ShelfMenu.tsx"

// The tray's width: two 76 px buttons and their gaps.
const OPEN = -168
const START = 10
const LEAVE_MS = 200

// One card is open at a time.
const [opened, setOpened] = createSignal<string | null>(null)

export function ShelfCard(props: ParentProps<{ id: string; title: string; reread: () => void }>) {
  const [menu, setMenu] = createSignal(false)
  const [drag, setDrag] = createSignal<number | null>(null)
  const [leaving, setLeaving] = createSignal(false)
  const open = () => opened() === props.id
  const offset = () => drag() ?? (open() ? OPEN : 0)
  let row: HTMLDivElement | undefined
  let start: { x: number; y: number; base: number } | null = null
  let swiped = false

  const close = () => open() && setOpened(null)
  // A tap elsewhere, a scroll or Escape closes it.
  createEffect(() => {
    if (!open()) return
    const outside = (e: Event) => {
      if (!row?.contains(e.target as Node)) close()
    }
    const onEscape = (e: KeyboardEvent) => e.key === "Escape" && close()
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", onEscape)
    window.addEventListener("scroll", close, { passive: true })
    onCleanup(() => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", onEscape)
      window.removeEventListener("scroll", close)
    })
  })
  onCleanup(close)

  const act = async (action: ShelfAction, until?: string) => {
    setMenu(false)
    close()
    // Focus moves on to the next card.
    const next = row?.nextElementSibling?.querySelector<HTMLElement>("a")
    setLeaving(true)
    if (!reducedMotion()) await new Promise((done) => setTimeout(done, LEAVE_MS))
    next?.focus({ preventScroll: true })
    if (!(await shelve(props.id, action, until, props.reread))) setLeaving(false)
  }

  const down = (e: PointerEvent) => {
    swiped = false
    if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("button")) return
    start = { x: e.clientX, y: e.clientY, base: open() ? OPEN : 0 }
  }
  const move = (e: PointerEvent) => {
    if (!start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (drag() === null) {
      // Clearly sideways before it starts, so scrolling is safe.
      if (Math.abs(dy) > START && Math.abs(dy) > Math.abs(dx)) start = null
      if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy) * 1.3) return
      swiped = true
      row?.setPointerCapture?.(e.pointerId)
      setOpened(props.id)
    }
    const to = (start?.base ?? 0) + dx
    setDrag(Math.min(0, to < OPEN ? OPEN + (to - OPEN) * 0.2 : to))
  }
  const up = (e: PointerEvent) => {
    const from = start
    const at = drag()
    start = null
    setDrag(null)
    if (!from || at === null) return
    const stays = e.type !== "pointercancel" && at < OPEN * (from.base ? 0.75 : 0.35)
    setOpened(stays ? props.id : null)
  }

  const keys = (e: KeyboardEvent) => {
    const key = shelfKey(e)
    if (!key) return
    e.preventDefault()
    if (key === "archive") void act("archive")
    else setMenu(true)
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the swipe and keys double the ⋯ menu
    <div
      ref={(el) => {
        row = el
        // A swipe, or a tap on an open card, does not follow the link.
        el.addEventListener(
          "click",
          (e) => {
            if ((e.target as HTMLElement).closest("button, [role=menu]")) return
            if (!swiped && !open()) return
            e.preventDefault()
            e.stopPropagation()
            if (!swiped) setOpened(null)
            swiped = false
          },
          true,
        )
      }}
      data-shelf={props.id}
      class="shelf-row"
      classList={{ open: offset() !== 0, menu: menu(), leaving: leaving() }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keys}
    >
      <Show when={offset() !== 0 || open()}>
        <div class="shelf-tray">
          <button
            type="button"
            onClick={() => {
              close()
              setMenu(true)
            }}
          >
            <ShelfIcon name="clock" />
            Snooze
          </button>
          <button type="button" class="archive" onClick={() => void act("archive")}>
            <ShelfIcon name="box" />
            Archive
          </button>
        </div>
      </Show>
      <div
        class="shelf-slide"
        classList={{ dragging: drag() !== null }}
        style={{ transform: offset() ? `translateX(${offset()}px)` : undefined }}
      >
        {props.children}
        <button
          type="button"
          class="shelf-more"
          aria-haspopup="menu"
          aria-expanded={menu()}
          aria-label={`Snooze or archive ${props.title}`}
          title="Snooze or archive"
          onClick={() => setMenu(!menu())}
        >
          <ShelfIcon name="more" />
        </button>
      </div>
      <Show when={menu()}>
        <ShelfMenu
          snoozed={false}
          archivable
          onSnooze={(until) => void act("snooze", until)}
          onArchive={() => void act("archive")}
          onEnd={() => void act("end")}
          onClose={() => {
            setMenu(false)
            row?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true })
          }}
        />
      </Show>
    </div>
  )
}
