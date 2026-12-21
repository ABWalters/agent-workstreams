// The To picker's list: a search box, the recent sessions, then every session by project. A session
// that has ended stays in its group, greyed, and cannot be chosen.
import { createSignal, For, Show } from "solid-js"
import type { KnownSession } from "../../shared/types.ts"
import { agoText, arrange, selectable } from "../sessionPicker.ts"
import { Icon } from "./ui.tsx"

export function SessionList(props: {
  sessions: KnownSession[]
  selected: string | null
  onPick: (session: KnownSession) => void
}) {
  const [query, setQuery] = createSignal("")
  const view = () => arrange(props.sessions, query())
  const now = Date.now()
  return (
    <div class="rounded-lg border border-border bg-card">
      <input
        type="search"
        aria-label="Search sessions or projects"
        placeholder="Search sessions or projects"
        class="h-11 w-full rounded-t-lg border-b border-border bg-transparent px-3 text-body text-foreground outline-none placeholder:text-muted-foreground"
        value={query()}
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      <div class="max-h-72 overflow-y-auto" role="listbox" aria-label="Sessions">
        <Show when={view().recent.length > 0}>
          <Heading>Recent</Heading>
          <For each={view().recent}>
            {(s) => (
              <Row s={s} now={now} selected={props.selected === s.id} onPick={props.onPick} />
            )}
          </For>
        </Show>
        <For each={view().groups}>
          {(group) => (
            <>
              <Heading>{group.name || "No folder"}</Heading>
              <For each={group.sessions}>
                {(s) => (
                  <Row s={s} now={now} selected={props.selected === s.id} onPick={props.onPick} />
                )}
              </For>
            </>
          )}
        </For>
        <Show when={view().groups.length === 0}>
          <p class="px-3 py-4 text-small text-muted-foreground">
            {props.sessions.length === 0
              ? "The hub has not met a session yet. Ask an agent to open a workstream first."
              : "No session matches."}
          </p>
        </Show>
      </div>
    </div>
  )
}

function Heading(props: { children: string }) {
  return (
    <p class="px-3 pt-3 pb-1 text-caption font-semibold uppercase tracking-wide text-muted-foreground">
      {props.children}
    </p>
  )
}

function Row(props: {
  s: KnownSession
  now: number
  selected: boolean
  onPick: (session: KnownSession) => void
}) {
  const gone = () => !selectable(props.s)
  return (
    <button
      type="button"
      role="option"
      aria-selected={props.selected}
      aria-disabled={gone()}
      disabled={gone()}
      onClick={() => props.onPick(props.s)}
      class="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left enabled:cursor-pointer enabled:hover:bg-accent disabled:opacity-45"
    >
      <span class="min-w-0 flex-1">
        <span class="block truncate text-ui font-semibold text-foreground">{props.s.title}</span>
        <span class="block truncate text-caption text-muted-foreground">
          {gone() ? "ended" : props.s.status === "online" ? "online" : "status unknown"} ·{" "}
          {agoText(props.s.lastSeen, props.now)}
          {props.s.workstreams > 0 ? ` · ${props.s.workstreams} workstreams` : ""}
        </span>
      </span>
      <Show when={props.selected}>
        <Icon name="check" class="text-agent" />
      </Show>
    </button>
  )
}
