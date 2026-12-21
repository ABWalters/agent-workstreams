// Needs you, as a sliver on the right edge: one dot per open question on this page, in the page's
// margin so no text is covered. One tap opens numbered stops with a preview of each question; a tap
// on a stop jumps to it (an Asks group's questions are its steps). The tap on the sliver only opens
// the stops: the bottom bar's Answer and Next already jump. On a wide screen the stops are always
// shown, with the question as a hover tooltip. It steps aside while the keyboard, a comment sheet or
// the Activity card is up, and it is absent on a finished page and when nothing needs you.
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js"
import { activityOpen } from "../activity.ts"
import { type AttentionItem, shortcutFor } from "../attention.ts"
import { jumpToBlock } from "./jump.ts"

const IDLE_MS = 6000
const SCROLL_PX = 24
const CLEAR_MS = 1600
const WIDE = "(min-width: 760px)"

function useWide() {
  const query = () => (typeof window === "undefined" ? undefined : window.matchMedia?.(WIDE))
  const [wide, setWide] = createSignal(query()?.matches ?? false)
  onMount(() => {
    const list = query()
    if (!list?.addEventListener) return
    const change = () => setWide(list.matches)
    list.addEventListener("change", change)
    onCleanup(() => list.removeEventListener("change", change))
  })
  return wide
}

export function NeedsYouSliver(props: {
  items: AttentionItem[]
  // Something covers the page's lower half: the keyboard or a comment sheet.
  covered: boolean
  finished: boolean
}) {
  const stops = () => props.items.filter((i) => i.kind === "question" || i.kind === "action")
  const wide = useWide()
  const [open, setOpen] = createSignal(false)
  const [active, setActive] = createSignal<string | null>(null)
  const [clear, setClear] = createSignal(false)
  const [said, setSaid] = createSignal("")
  let root: HTMLElement | undefined
  let button: HTMLButtonElement | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  let clearTimer: ReturnType<typeof setTimeout> | undefined
  const hidden = () => props.covered || activityOpen()
  const shown = () => wide() || open()

  const close = (refocus = false) => {
    clearTimeout(idle)
    setOpen(false)
    if (refocus) button?.focus()
  }
  const arm = () => {
    clearTimeout(idle)
    idle = setTimeout(() => close(), IDLE_MS)
  }
  const toggle = () => {
    if (open()) return close()
    setOpen(true)
    arm()
    queueMicrotask(() => root?.querySelector<HTMLElement>(".stop")?.focus())
  }
  const jump = (item: AttentionItem) => {
    setActive(item.key)
    close()
    jumpToBlock(item.block, item.question)
  }
  const step = (delta: 1 | -1) => {
    const list = stops()
    if (list.length === 0) return
    const at = list.findIndex((i) => i.key === active())
    const to = at < 0 ? (delta > 0 ? 0 : list.length - 1) : (at + delta + list.length) % list.length
    const item = list[to]
    if (item) jump(item)
  }

  // A polite line for a screen reader: a question that arrives, and the last one done.
  let known: Set<string> | null = null
  createEffect(
    on(stops, (list) => {
      const keys = new Set(list.map((i) => i.key))
      if (known) {
        const added = list.filter((i) => !known?.has(i.key))
        if (added[0]) setSaid(`New question: ${added[0].label}`)
        if (known.size > 0 && keys.size === 0 && !props.finished) {
          setSaid("All clear")
          setClear(true)
          clearTimeout(clearTimer)
          clearTimer = setTimeout(() => setClear(false), CLEAR_MS)
        }
      }
      known = keys
      if (keys.size === 0) close()
    }),
  )

  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open()) {
        e.preventDefault()
        close(true)
      } else if (shortcutFor(e) === "needs" && !hidden() && !props.finished) {
        e.preventDefault()
        step(1)
      }
    }
    const away = (e: Event) => {
      if (open() && !root?.contains(e.target as Node)) close()
    }
    let from = window.scrollY
    const scroll = () => {
      if (open() && Math.abs(window.scrollY - from) > SCROLL_PX) close()
      if (!open()) from = window.scrollY
    }
    document.addEventListener("keydown", key)
    document.addEventListener("pointerdown", away)
    window.addEventListener("scroll", scroll, { passive: true })
    onCleanup(() => {
      document.removeEventListener("keydown", key)
      document.removeEventListener("pointerdown", away)
      window.removeEventListener("scroll", scroll)
      clearTimeout(idle)
      clearTimeout(clearTimer)
    })
  })
  createEffect(() => {
    if (hidden()) close()
  })

  const onListKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
    e.preventDefault()
    const all = [...(root?.querySelectorAll<HTMLElement>(".stop") ?? [])]
    const at = all.indexOf(document.activeElement as HTMLElement)
    const to = (at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length
    all[to]?.focus()
    arm()
  }

  return (
    <Show when={!props.finished}>
      <p class="sr-only" role="status" aria-live="polite">
        {said()}
      </p>
      <Show when={stops().length > 0 || clear()}>
        <nav
          ref={(el) => (root = el)}
          class="sliver"
          data-sliver
          data-hidden={hidden()}
          data-open={shown()}
          aria-label="Open questions"
          aria-hidden={hidden() ? "true" : undefined}
          inert={hidden()}
        >
          <Show when={stops().length > 0} fallback={<span class="sliver-clear">All clear</span>}>
            <Show when={shown()}>
              <ol class="sliver-stops" onKeyDown={onListKey} onPointerDown={arm}>
                <For each={stops()}>
                  {(item, i) => (
                    <li>
                      <button
                        type="button"
                        class="stop"
                        data-active={active() === item.key}
                        aria-label={`Question ${i() + 1} of ${stops().length}: ${item.label}`}
                        onClick={() => jump(item)}
                      >
                        <span class="stop-num">{i() + 1}</span>
                        <span class="stop-text">
                          {item.label}
                          <Show when={wide()}>
                            <span class="stop-kbd" aria-hidden="true">
                              <kbd>n</kbd> next
                            </span>
                          </Show>
                        </span>
                      </button>
                    </li>
                  )}
                </For>
              </ol>
            </Show>
            <Show when={!wide()}>
              <button
                ref={button}
                type="button"
                class="sliver-btn"
                aria-expanded={open()}
                aria-label={`${stops().length} ${stops().length === 1 ? "question needs" : "questions need"} you. ${open() ? "Hide" : "Show"} them`}
                onClick={toggle}
              >
                <For each={stops()}>
                  {(item) => <span class="sliver-dot" data-active={active() === item.key} />}
                </For>
              </button>
            </Show>
          </Show>
        </nav>
      </Show>
    </Show>
  )
}
