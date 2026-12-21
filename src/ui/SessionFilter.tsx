// The Sessions filter on Home: a multi-select of main chats, shown beside the tabs. Each option names
// the session with its directory and counts; a search box appears past six sessions. The chosen
// sessions show as removable chips, with Clear.
import { createMemo, createSignal, For, Show } from "solid-js"
import type { SessionSummary } from "../shared/types.ts"
import { Icon } from "./components/ui.tsx"
import { lastSegment } from "./sessionFilter.ts"

const SEARCH_ABOVE = 6

export function SessionFilter(props: {
  sessions: SessionSummary[]
  selected: string[]
  onChange: (sessions: string[]) => void
}) {
  const [open, setOpen] = createSignal(false)
  const [query, setQuery] = createSignal("")
  const titleOf = (id: string) => props.sessions.find((s) => s.id === id)?.title ?? id
  const matches = createMemo(() => {
    const q = query().trim().toLowerCase()
    if (!q) return props.sessions
    return props.sessions.filter(
      (s) => s.title.toLowerCase().includes(q) || s.directory.toLowerCase().includes(q),
    )
  })
  const toggle = (id: string) => {
    props.onChange(
      props.selected.includes(id)
        ? props.selected.filter((s) => s !== id)
        : [...props.selected, id],
    )
  }

  return (
    <div class="flex flex-col gap-2">
      <div class="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open()}
          onClick={() => setOpen(!open())}
          class="inline-flex h-9 items-center gap-2 rounded-pill border border-border-strong bg-card px-3.5 text-small font-medium text-foreground"
        >
          Sessions
          <span class="tabular-nums text-muted-foreground">{props.sessions.length}</span>
          <Icon name="down" class="size-3.5 text-muted-foreground" />
        </button>
        <Show when={open()}>
          <div class="absolute left-0 z-20 mt-2 w-80 rounded-lg border border-border bg-card p-2 shadow-float">
            <Show when={props.sessions.length > SEARCH_ABOVE}>
              <input
                aria-label="Search sessions"
                placeholder="Search sessions…"
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
                class="mb-2 h-9 w-full rounded-md border border-border-strong bg-background px-2.5 text-small text-foreground"
              />
            </Show>
            <div
              role="listbox"
              aria-multiselectable="true"
              aria-label="Sessions"
              class="flex flex-col"
            >
              <For each={matches()}>
                {(s) => (
                  <label class="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-accent">
                    <input
                      type="checkbox"
                      checked={props.selected.includes(s.id)}
                      onChange={() => toggle(s.id)}
                      class="size-4 accent-primary"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-small font-medium text-foreground">
                        {s.title}
                      </span>
                      <span class="block truncate text-caption text-muted-foreground">
                        {lastSegment(s.directory)}
                      </span>
                    </span>
                    <span class="shrink-0 text-caption tabular-nums text-muted-foreground">
                      {s.workstreamCount} · {s.needsYouCount} need you
                    </span>
                  </label>
                )}
              </For>
              <Show when={matches().length === 0}>
                <p class="px-2 py-2 text-small text-muted-foreground">No session matches.</p>
              </Show>
            </div>
          </div>
        </Show>
      </div>
      <Show when={props.selected.length > 0}>
        <div class="flex flex-wrap items-center gap-2">
          <For each={props.selected}>
            {(id) => (
              <span class="inline-flex h-7 items-center gap-1 rounded-pill bg-agent-soft pl-3 pr-1 text-caption text-foreground">
                {titleOf(id)}
                <button
                  type="button"
                  aria-label={`Remove ${titleOf(id)}`}
                  onClick={() => toggle(id)}
                  class="inline-flex size-5 items-center justify-center rounded-full hover:bg-card"
                >
                  <Icon name="x" class="size-3" />
                </button>
              </span>
            )}
          </For>
          <button
            type="button"
            onClick={() => props.onChange([])}
            class="text-caption text-muted-foreground underline decoration-border-strong underline-offset-4 hover:text-foreground"
          >
            Clear
          </button>
        </div>
      </Show>
    </div>
  )
}
