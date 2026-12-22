// The Activity dot, top right on Home and on every page, and the card it opens: what changed on every
// workstream. Grey dot when quiet, an ink count when something is unread. The card is a popover on a
// wide screen and a sheet on a phone; an outside tap, Escape or a swipe up closes it.

import type { HomeEntry } from "@status-hub/contract"
import {
  ACTIVITY_LIMIT,
  type ActivityRow,
  activityRows,
  markAllSeen,
  shortcutFor,
} from "@status-hub/core"
import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { activityOpen, setActivityOpen } from "../activity.ts"
import { transport } from "../platform.ts"
import { clock } from "./Updates.tsx"
import { Icon } from "./ui.tsx"

const SWIPE = 48
const TONE = {
  attention: "bg-agent",
  done: "bg-tone-done-bar",
  neutral: "bg-tone-neutral-bar",
} as const

export function ActivityDot(props: { entries: () => HomeEntry[] }) {
  const rows = createMemo(() => activityRows(props.entries()))
  const unread = () => rows().filter((r) => r.unread).length
  const [scrolled, setScrolled] = createSignal(false)
  let dot: HTMLButtonElement | undefined
  let card: HTMLDivElement | undefined

  const close = (refocus = false) => {
    setActivityOpen(false)
    if (refocus) dot?.focus()
  }
  onMount(() => {
    const scroll = () => setScrolled(window.scrollY > 8)
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activityOpen()) {
        e.preventDefault()
        close(true)
      } else if (shortcutFor(e) === "activity") {
        e.preventDefault()
        setActivityOpen(!activityOpen())
      }
    }
    scroll()
    window.addEventListener("scroll", scroll, { passive: true })
    document.addEventListener("keydown", key)
    onCleanup(() => {
      window.removeEventListener("scroll", scroll)
      document.removeEventListener("keydown", key)
      setActivityOpen(false)
    })
  })
  createEffect(() => {
    if (activityOpen()) queueMicrotask(() => card?.focus())
  })

  let startY = 0
  const label = () => {
    const n = unread()
    return n > 0 ? `Activity, ${n} unread` : "Activity, nothing new"
  }
  return (
    <>
      <button
        ref={dot}
        type="button"
        class="activity-dot"
        data-activity
        data-unread={unread() > 0}
        data-scrolled={scrolled()}
        aria-label={label()}
        aria-haspopup="dialog"
        aria-expanded={activityOpen()}
        title="Activity (t)"
        onClick={() => setActivityOpen(!activityOpen())}
      >
        <span class="activity-disc">{unread() > 0 ? (unread() > 9 ? "9+" : unread()) : ""}</span>
      </button>
      <Show when={activityOpen()}>
        <div class="activity-scrim" data-activity-scrim onPointerDown={() => close()} />
        <div
          ref={card}
          role="dialog"
          aria-label="Recent activity"
          tabindex="-1"
          class="activity-card"
          data-activity-card
          onTouchStart={(e) => {
            startY = e.touches[0]?.clientY ?? 0
          }}
          onTouchEnd={(e) => {
            const end = e.changedTouches[0]?.clientY ?? startY
            if (startY - end > SWIPE && (card?.scrollTop ?? 0) === 0) close(true)
          }}
        >
          <div class="flex items-center gap-2.5 px-4.5 pb-2.5 pt-4">
            <h2 class="font-serif text-heading font-medium text-foreground">Activity</h2>
            <button
              type="button"
              disabled={unread() === 0}
              onClick={() => markAllSeen(transport, rows())}
              class="ml-auto inline-flex h-8 items-center whitespace-nowrap rounded-pill border border-border-strong px-3 text-small font-medium text-foreground disabled:opacity-45"
            >
              Mark all seen
            </button>
          </div>
          <Show
            when={rows().length > 0}
            fallback={
              <p class="px-4.5 pb-5 pt-1 font-serif text-lede text-muted-foreground">
                Nothing new.{" "}
                <span class="text-muted-foreground">Updates from every workstream land here.</span>
              </p>
            }
          >
            <ul class="flex flex-col pb-1.5">
              <For each={rows().slice(0, ACTIVITY_LIMIT)}>{(row) => <Row row={row} />}</For>
            </ul>
          </Show>
        </div>
      </Show>
    </>
  )
}

function Row(props: { row: ActivityRow }) {
  return (
    <li class="border-t border-border first:border-t-0">
      <a
        href={props.row.href}
        data-unread={props.row.unread}
        data-kind={props.row.kind}
        class="activity-row relative flex min-h-14 items-start gap-2.5 py-2.5 pl-4.5 pr-3.5 text-foreground no-underline hover:bg-muted"
      >
        <Show when={props.row.unread}>
          <span class="activity-unread" aria-hidden="true" />
        </Show>
        <span class={`mt-2 size-2.25 shrink-0 rounded-full ${TONE[props.row.tone]}`} />
        <span class="min-w-0 flex-1">
          <span class="flex items-baseline gap-2 text-small text-muted-foreground">
            <span class="min-w-0 truncate">{props.row.title}</span>
            <time class="ml-auto shrink-0 tabular-nums">{clock(props.row.at)}</time>
          </span>
          <span
            class={`line-clamp-2 text-ui leading-snug ${props.row.unread ? "font-medium" : "text-muted-foreground"}`}
          >
            {props.row.text}
          </span>
          <Show when={props.row.changes}>
            <span class="mt-0.5 block text-small text-agent-ink">
              {props.row.changes}
              <span class="sr-only"> since you looked</span>
            </span>
          </Show>
        </span>
        <Icon name="chev" class="mt-2 size-4 shrink-0 text-muted-foreground" />
      </a>
    </li>
  )
}
