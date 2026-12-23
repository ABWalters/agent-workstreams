// The Snoozed and Archived lists, and the line under Home's cards that leads to them. The URL hash
// (#snoozed, #archived) says which list is open.

import { type HomeEntry, needsYou, type SessionSummary } from "@status-hub/contract"
import {
  type AwayView,
  archivedLine,
  archivedOf,
  backWhen,
  sayTime,
  snoozedOf,
} from "@status-hub/core"
import { createSignal, For, Show } from "solid-js"
import { pageHref } from "../panel.ts"
import { SessionFilter } from "../SessionFilter.tsx"
import { shelve } from "../shelf.ts"
import { Orb } from "./Orb.tsx"
import { ShelfIcon } from "./ShelfIcon.tsx"
import { ShelfMenu } from "./ShelfMenu.tsx"

// `base` is Home's address, for a list that also stands beside an open page. `snoozed={false}` where
// Snoozed is a pill already (the side panel).
export function AwayLinks(props: { entries: HomeEntry[]; base?: string; snoozed?: boolean }) {
  const Link = (p: { view: AwayView; label: string; count: number }) => (
    <Show when={p.count > 0}>
      <a
        href={`${props.base ?? ""}#${p.view}`}
        class="inline-flex min-h-11 items-center gap-2 text-muted-foreground no-underline hover:text-foreground"
      >
        <ShelfIcon name={p.view === "snoozed" ? "clock" : "box"} />
        {p.label}
        <span class="tabular-nums text-foreground">{p.count}</span>
      </a>
    </Show>
  )
  return (
    <div class="mt-2 flex gap-5 text-small">
      <Show when={props.snoozed !== false}>
        <Link view="snoozed" label="Snoozed" count={snoozedOf(props.entries).length} />
      </Show>
      <Link view="archived" label="Archived" count={archivedOf(props.entries).length} />
    </div>
  )
}

export function AwayList(props: {
  view: AwayView
  entries: HomeEntry[]
  sessions: SessionSummary[]
  picked: string[]
  onPick: (ids: string[]) => void
  reread: () => void
}) {
  const snoozed = () => snoozedOf(props.entries)
  const archived = () => archivedOf(props.entries)
  const shown = () => (props.view === "snoozed" ? snoozed() : archived())
  const next = () => {
    const until = snoozed()[0]?.workstream.snoozed?.until
    return until ? `Next back ${sayTime(new Date(until))}.` : ""
  }
  return (
    <>
      <a
        href="#needs"
        class="mt-2 inline-flex min-h-11 items-center text-ui font-medium text-muted-foreground no-underline"
      >
        ‹ Home
      </a>
      <h1 class="font-serif text-display font-semibold tracking-tight text-foreground">
        {shown().length || "Nothing"} {props.view}.{" "}
        <span class="font-medium text-muted-foreground">
          {props.view === "snoozed" ? next() : shown().length ? "Nothing is deleted." : ""}
        </span>
      </h1>
      <SessionFilter
        sessions={props.sessions}
        selected={props.picked}
        onChange={props.onPick}
        count={shown().length}
      >
        <div class="inline-flex rounded-pill bg-muted p-1">
          <For each={["snoozed", "archived"] as const}>
            {(view) => (
              <a
                href={`#${view}`}
                aria-current={props.view === view ? "page" : undefined}
                class={`inline-flex h-8 items-center gap-2 rounded-pill px-3.5 text-small font-medium capitalize no-underline ${
                  props.view === view
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground"
                }`}
              >
                {view}
                <span class="tabular-nums text-muted-foreground">
                  {(view === "snoozed" ? snoozed() : archived()).length}
                </span>
              </a>
            )}
          </For>
        </div>
      </SessionFilter>
      <div class="mt-5 flex flex-col gap-2.5">
        <For each={shown()}>{(entry) => <AwayRow entry={entry} reread={props.reread} />}</For>
        <Show when={shown().length === 0}>
          <p class="py-6 text-body text-muted-foreground">
            {props.view === "snoozed"
              ? "A snoozed workstream waits here until its time or the agent's reply, or a new question."
              : "An archived workstream stays here until you restore it or the agent writes to it. Nothing is deleted."}
          </p>
        </Show>
      </div>
    </>
  )
}

export function AwayRow(props: { entry: HomeEntry; reread: () => void }) {
  const [menu, setMenu] = createSignal(false)
  const w = () => props.entry.workstream
  const who = () => {
    const a = w().archived
    return a ? archivedLine(a) : ""
  }
  const act = (action: "snooze" | "end" | "restore", until?: string) => {
    setMenu(false)
    void shelve(w().id, action, until, props.reread)
  }
  return (
    <div class="shelf-row" classList={{ menu: menu() }} data-shelf={w().id}>
      <div class="flex gap-3.5 rounded-lg border border-border bg-card p-4 shadow-card">
        <span class="mt-px flex shrink-0">
          <Orb size={32} id={w().id} state={w().state} />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2.5">
            <a
              href={pageHref(w().id)}
              class="min-w-0 truncate text-strong font-semibold text-foreground no-underline"
            >
              {w().title}
            </a>
            <Show when={w().snoozed && needsYou(props.entry) && props.entry.needsYou > 0}>
              <span class="ml-auto inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-agent px-2.5 text-caption text-agent-ink">
                <span class="size-2 rounded-full bg-agent" aria-hidden="true" />
                {props.entry.needsYou} {props.entry.needsYou === 1 ? "needs" : "need"} you
              </span>
            </Show>
          </div>
          <div class="mt-1.5 flex items-center gap-3 text-ui text-muted-foreground">
            <Show
              when={w().snoozed}
              fallback={<span class="min-w-0 flex-1 truncate">{who()}</span>}
            >
              {(s) => (
                <span class="min-w-0 flex-1">
                  <button
                    type="button"
                    class="text-link"
                    title="Change snooze"
                    aria-haspopup="menu"
                    onClick={() => setMenu(true)}
                  >
                    {backWhen(s())}
                  </button>
                </span>
              )}
            </Show>
            <button
              type="button"
              class="shelf-pill"
              aria-label={`${w().snoozed ? "End snooze for" : "Restore"} ${w().title}`}
              onClick={() => act(w().snoozed ? "end" : "restore")}
            >
              {w().snoozed ? "End snooze" : "Restore"}
            </button>
          </div>
        </div>
      </div>
      <Show when={menu()}>
        <ShelfMenu
          snoozed
          archivable={false}
          onSnooze={(until) => act("snooze", until)}
          onArchive={() => {}}
          onEnd={() => act("end")}
          onClose={() => setMenu(false)}
        />
      </Show>
    </div>
  )
}
