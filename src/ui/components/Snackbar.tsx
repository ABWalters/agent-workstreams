// The one snackbar: a pill at the bottom of the viewport, centred, showing the head of the notice
// queue. It holds while hovered or focused, dismisses on Escape and lifts above the reply box when
// the box is in the way. A wrapper centres it, so the pill's own motion never fights the centring.
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js"
import { Portal } from "solid-js/web"
import { current, dismiss, type Notice } from "../snackbar.ts"
import { Icon } from "./ui.tsx"

const EDGE = 24
const GAP = 12
const PILL_HEIGHT = 56

export function Snackbar(props: { anchor?: () => HTMLElement | undefined }) {
  const [lift, setLift] = createSignal(EDGE)
  const [held, setHeld] = createSignal(false)

  // Above the reply box when it reaches into the notice's band; otherwise at the edge.
  const measure = () => {
    const box = props.anchor?.()
    if (!box) return setLift(EDGE)
    const r = box.getBoundingClientRect()
    const inBand = r.bottom > window.innerHeight - EDGE - PILL_HEIGHT
    setLift(inBand ? Math.max(EDGE, window.innerHeight - r.top + GAP) : EDGE)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  let remaining = 0
  let started = 0
  // The hold timer. A new notice starts its full hold; hover or focus stops the clock and keeps
  // what was left.
  createEffect(
    on([current, held], ([n, h], prev) => {
      if (prev && prev[0]?.id === n?.id) {
        if (h) remaining = Math.max(0, remaining - (Date.now() - started))
      } else if (n) {
        remaining = n.ms
      }
      clearTimeout(timer)
      if (!n || h) return
      started = Date.now()
      timer = setTimeout(() => dismiss(n.id), remaining)
    }),
  )

  onMount(() => {
    measure()
    const esc = (e: KeyboardEvent) => {
      const n = current()
      if (n && e.key === "Escape") dismiss(n.id)
    }
    window.addEventListener("scroll", measure, { passive: true })
    window.addEventListener("resize", measure)
    document.addEventListener("keydown", esc)
    onCleanup(() => {
      clearTimeout(timer)
      window.removeEventListener("scroll", measure)
      window.removeEventListener("resize", measure)
      document.removeEventListener("keydown", esc)
    })
  })

  return (
    <Portal>
      <Show when={current()} keyed>
        {(n) => <Pill notice={n} lift={lift()} onHold={setHeld} />}
      </Show>
    </Portal>
  )
}

function Pill(props: { notice: Notice; lift: number; onHold: (on: boolean) => void }) {
  return (
    <div
      class="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom: `${props.lift}px` }}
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
        <Icon name="check" />
        <span class="whitespace-nowrap">{props.notice.text}</span>
        <For each={props.notice.actions}>
          {(action) =>
            action.href ? (
              <a
                href={action.href}
                onClick={() => dismiss(props.notice.id)}
                class="inline-flex h-9 shrink-0 items-center rounded-pill bg-overlay-muted px-4 font-semibold text-overlay-foreground no-underline"
              >
                {action.label}
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  action.run?.()
                  dismiss(props.notice.id)
                }}
                class="inline-flex h-9 shrink-0 items-center rounded-pill bg-overlay-muted px-4 font-semibold text-overlay-foreground"
              >
                {action.label}
              </button>
            )
          }
        </For>
      </div>
    </div>
  )
}
