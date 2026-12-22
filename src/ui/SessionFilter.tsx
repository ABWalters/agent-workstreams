// The session filter on Home: a round button beside the tabs with the number of chosen sessions,
// and one line under them that names those sessions and never wraps. The picker is a popover, or a
// bottom sheet on a phone (SessionFilter.css); ticks apply at once.

import type { SessionSummary } from "@status-hub/contract"
import { lastSegment, sessionNames, toggleSession } from "@status-hub/core"
import { createMemo, createSignal, For, onCleanup, onMount, type ParentProps, Show } from "solid-js"
import { Icon } from "./components/ui.tsx"
import "./SessionFilter.css"

const SEARCH_ABOVE = 6

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

export function SessionFilter(
  props: ParentProps<{
    sessions: SessionSummary[]
    selected: string[]
    onChange: (sessions: string[]) => void
    // How many workstreams the choice shows.
    count: number
  }>,
) {
  let button!: HTMLButtonElement
  const [open, setOpen] = createSignal(false)
  const [query, setQuery] = createSignal("")
  const chosen = () => props.selected.length
  const names = () => sessionNames(props.selected, props.sessions)
  const matches = createMemo(() => {
    const q = query().trim().toLowerCase()
    if (!q) return props.sessions
    return props.sessions.filter((s) => `${s.title} ${s.directory}`.toLowerCase().includes(q))
  })
  const toggle = (id: string) => props.onChange(toggleSession(props.selected, id))
  const close = () => {
    setOpen(false)
    setQuery("")
    button.focus()
  }
  const clear = () => {
    props.onChange([])
    button.focus()
  }
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open()) close()
    }
    document.addEventListener("keydown", onKey)
    onCleanup(() => document.removeEventListener("keydown", onKey))
  })

  return (
    <>
      <div class="session-row relative mt-7 flex items-center justify-between gap-2">
        {props.children}
        <button
          ref={button}
          type="button"
          class="hit session-button"
          classList={{ on: chosen() > 0 }}
          aria-haspopup="dialog"
          aria-expanded={open()}
          aria-label={
            chosen()
              ? `Filter by session, ${plural(chosen(), "session")} chosen`
              : "Filter by session"
          }
          title={chosen() ? names() : "Filter by session"}
          onClick={() => (open() ? close() : setOpen(true))}
        >
          <Icon name="filter" class="size-4.5" />
          <Show when={chosen() > 0}>
            <span class="session-badge" aria-hidden="true">
              {chosen()}
            </span>
          </Show>
        </button>
        <Show when={open()}>
          <button
            type="button"
            class="session-scrim"
            aria-label="Close"
            tabindex="-1"
            onClick={close}
          />
          <div role="dialog" aria-label="Show sessions" class="session-panel">
            <div class="flex min-h-11 items-center justify-between px-2.5">
              <h2 class="font-serif text-heading font-medium">Show sessions</h2>
              <Show when={chosen() > 0}>
                <button type="button" class="text-link" onClick={() => props.onChange([])}>
                  Clear
                </button>
              </Show>
            </div>
            <Show when={props.sessions.length > SEARCH_ABOVE}>
              <input
                aria-label="Search sessions"
                placeholder="Search sessions…"
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
                class="mx-2 mb-2 h-10 shrink-0 rounded-md border border-border-strong bg-background px-3 text-body text-foreground"
              />
            </Show>
            <div class="session-options">
              <For each={matches()}>
                {(s) => (
                  <label class="flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 hover:bg-accent">
                    <input
                      type="checkbox"
                      checked={props.selected.includes(s.id)}
                      onChange={() => toggle(s.id)}
                      class="size-5 shrink-0 accent-primary"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="line-clamp-2 break-words text-small font-medium text-foreground">
                        {s.title}
                      </span>
                      <span class="block truncate text-caption text-muted-foreground">
                        {lastSegment(s.directory)} · {plural(s.workstreamCount, "workstream")}
                      </span>
                    </span>
                    <Show when={s.needsYouCount > 0}>
                      <span class="inline-flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
                        <span class="size-1.5 rounded-full bg-agent" aria-hidden="true" />
                        {s.needsYouCount} {s.needsYouCount === 1 ? "needs" : "need"} you
                      </span>
                    </Show>
                  </label>
                )}
              </For>
              <Show when={matches().length === 0}>
                <p class="px-2.5 py-2 text-small text-muted-foreground">No session matches.</p>
              </Show>
            </div>
            <button type="button" class="session-done" onClick={close}>
              Show {plural(props.count, "workstream")}
            </button>
          </div>
        </Show>
      </div>
      <Show when={chosen() > 0}>
        <div class="flex h-11 items-center gap-4 text-small text-muted-foreground">
          <button
            type="button"
            class="flex h-11 min-w-0 flex-1 cursor-pointer items-center text-left"
            title={names()}
            onClick={() => setOpen(true)}
          >
            <Show when={chosen() > 1}>
              <b class="shrink-0 whitespace-nowrap font-medium text-foreground">
                {chosen()} sessions:&nbsp;
              </b>
            </Show>
            <span class="truncate" classList={{ "font-medium text-foreground": chosen() === 1 }}>
              {names()}
            </span>
          </button>
          <button type="button" class="hit text-link" onClick={clear}>
            Clear
          </button>
        </div>
      </Show>
    </>
  )
}
