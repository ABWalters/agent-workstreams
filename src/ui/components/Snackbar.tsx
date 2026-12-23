// The one snackbar: a pill centred at the bottom of the page, showing a send that can still be
// taken back (SendPill.tsx), else the head of the notice queue (snackbar.ts). It sits just above the bottom composer, so the composer never covers it, and it
// follows the composer as the keyboard opens, the text grows or the page scrolls. Without a composer
// it stays at the bottom edge, above the keyboard and the home-indicator inset. It holds while
// hovered or focused, and dismisses on Escape or after NOTICE_MS.
import { createEffect, createSignal, on, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { current, dismiss, NOTICE_MS, type Notice } from "../snackbar.ts"
import { Ring } from "./Ring.tsx"
import { createSendPill, SendPill } from "./SendPill.tsx"
import { Icon } from "./ui.tsx"

const EDGE = 24
const GAP = 12

// The CSS `bottom` of the pill. Above the composer's top edge when there is one: the composer's
// rectangle already includes the keyboard lift, so no separate term is needed. Otherwise the edge
// inset, the home-indicator inset and the keyboard inset (`--kb`).
export function bottomFor(composerTop: number | undefined, viewportHeight: number): string {
  if (composerTop === undefined) {
    return `calc(${EDGE}px + env(safe-area-inset-bottom, 0px) + var(--kb, 0px))`
  }
  return `${Math.max(EDGE, viewportHeight - composerTop + GAP)}px`
}

export function Snackbar(props: {
  anchor?: () => HTMLElement | undefined
  // The workstream on screen; null on Home.
  here?: string
  // False inside the app, which draws the sends itself.
  sends?: boolean
  onUndone?: (id: string) => void
}) {
  const here = () => props.here ?? null
  const send = createSendPill(here)
  // An Undo of the user's last action goes first.
  const sent = () => (props.sends === false || current()?.undo ? null : send())
  const [bottom, setBottom] = createSignal(bottomFor(undefined, 0))
  const [held, setHeld] = createSignal(false)

  const measure = () => {
    const box = props.anchor?.()
    setBottom(bottomFor(box?.getBoundingClientRect().top, window.innerHeight))
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let remaining = 0
  let started = 0
  // The hold timer. A new notice starts its full hold; hover or focus stops the clock and keeps
  // what was left.
  createEffect(
    on([current, held], ([n, hovered], prev) => {
      const h = hovered && !n?.undo
      if (prev && prev[0]?.id === n?.id) {
        if (h) remaining = Math.max(0, remaining - (Date.now() - started))
      } else if (n) {
        remaining = NOTICE_MS
      }
      clearTimeout(timer)
      if (!n || h) return
      started = Date.now()
      timer = setTimeout(() => dismiss(n.id), remaining)
    }),
  )

  onMount(() => {
    measure()
    const vv = window.visualViewport
    const esc = (e: KeyboardEvent) => {
      const n = current()
      if (n && e.key === "Escape") dismiss(n.id)
    }
    // The composer grows as text is typed, so the pill follows its height too.
    const resized = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure)
    const box = props.anchor?.()
    if (box) resized?.observe(box)
    window.addEventListener("scroll", measure, { passive: true })
    window.addEventListener("resize", measure)
    vv?.addEventListener("resize", measure)
    vv?.addEventListener("scroll", measure)
    document.addEventListener("keydown", esc)
    onCleanup(() => {
      clearTimeout(timer)
      resized?.disconnect()
      window.removeEventListener("scroll", measure)
      window.removeEventListener("resize", measure)
      vv?.removeEventListener("resize", measure)
      vv?.removeEventListener("scroll", measure)
      document.removeEventListener("keydown", esc)
    })
  })

  // The composer may have changed height since the last scroll or resize.
  createEffect(on(() => sent()?.id, measure, { defer: true }))

  return (
    <Portal>
      <Show
        when={sent()}
        fallback={
          <Show when={current()} keyed>
            {(n) => <Pill notice={n} bottom={bottom()} onHold={setHeld} />}
          </Show>
        }
      >
        {(pill) => (
          <div
            class="snack-wrap pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
            style={{ bottom: bottom() }}
          >
            <SendPill pill={pill()} here={here()} onUndone={props.onUndone} />
          </div>
        )}
      </Show>
    </Portal>
  )
}

function Pill(props: { notice: Notice; bottom: string; onHold: (on: boolean) => void }) {
  // A pill replaced under the pointer gets no mouseleave.
  onCleanup(() => props.onHold(false))
  return (
    <div
      class="snack-wrap pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom: props.bottom }}
    >
      <div
        role="status"
        aria-live="polite"
        ref={(el) => {
          el.addEventListener("mouseenter", () => props.onHold(true))
          el.addEventListener("mouseleave", () => props.onHold(false))
          el.addEventListener("focusin", () => props.onHold(true))
          el.addEventListener("focusout", () => props.onHold(false))
        }}
        class="snackbar-enter pointer-events-auto inline-flex items-center gap-2.5 rounded-pill bg-overlay py-1.5 pl-4.5 pr-1.5 text-ui text-overlay-foreground shadow-float"
      >
        <Show when={props.notice.undo} fallback={<Icon name="check" />}>
          <Ring key={String(props.notice.id)} left={NOTICE_MS} ms={NOTICE_MS} />
        </Show>
        <span class="whitespace-nowrap">{props.notice.text}</span>
        <Show when={props.notice.action} keyed>
          {(action) => (
            <button
              type="button"
              onClick={() => {
                action.run()
                dismiss(props.notice.id)
              }}
              class="inline-flex h-9 shrink-0 items-center rounded-pill bg-overlay-muted px-4 font-semibold text-overlay-foreground"
            >
              {action.label}
            </button>
          )}
        </Show>
      </div>
    </div>
  )
}
