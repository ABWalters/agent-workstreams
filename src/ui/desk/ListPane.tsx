// The list that stays: brand, tabs, one compact row per thread and the start composer.
import type { HomeEntry, Stale } from "@threadwrangler/contract"
import {
  backLine,
  backUnseen,
  deskRow,
  type HomeSnapshot,
  type HomeTab,
  sentLine,
  withStarting,
} from "@threadwrangler/core"
import { createEffect, For, on, Show } from "solid-js"
import { AwayLinks } from "../components/Away.tsx"
import { NudgeButton } from "../components/NudgeButton.tsx"
import { Orb } from "../components/Orb.tsx"
import { RequestCard } from "../components/RequestCard.tsx"
import { ShelfCard } from "../components/ShelfCard.tsx"
import { Icon } from "../components/ui.tsx"
import { Tabs } from "../Home.tsx"
import { PlanStrip } from "../Plan.tsx"
import { storage } from "../platform.ts"
import { SessionFilter } from "../SessionFilter.tsx"
import { StartPill } from "../StartPill.tsx"
import { notSent } from "../sends.ts"
import { state as start } from "../startDraft.ts"
import "../shelf.css"

export function ListPane(props: {
  state: HomeSnapshot
  choose: (tab: HomeTab) => void
  chooseSessions: (ids: string[]) => void
  reread: () => void
  // The row that is open or under the keyboard.
  current?: string | null
  onHide: () => void
}) {
  let rows: HTMLDivElement | undefined
  // The current row stays in sight as it moves.
  createEffect(
    on(
      () => props.current,
      (id) => {
        if (id) rows?.querySelector(`[data-row="${id}"]`)?.scrollIntoView?.({ block: "nearest" })
      },
    ),
  )
  return (
    <aside class="desk-pane desk-left" aria-label="Threads">
      <div class="desk-bar">
        <Orb size={16} />
        <a href="/" class="text-ui font-semibold text-foreground no-underline">
          Threadwrangler
        </a>
        <button
          type="button"
          class="desk-toggle ml-auto"
          title="Hide the list ([)"
          onClick={props.onHide}
        >
          <Icon name="back" />
          <span class="sr-only">Hide the list</span>
        </button>
      </div>
      <div class="desk-tabs">
        <SessionFilter
          sessions={props.state.sessions}
          selected={props.state.picked}
          onChange={props.chooseSessions}
          count={props.state.count}
        >
          <Tabs active={props.state.tab} counts={props.state.counts} onChoose={props.choose} />
        </SessionFilter>
      </div>
      <div ref={rows} class="desk-scroll px-2 pb-3">
        <For each={withStarting(props.state.requests, start(), props.state.now)}>
          {(request) => (
            <div class="mb-2">
              <RequestCard request={request} reread={props.reread} />
            </div>
          )}
        </For>
        <For each={props.state.fresh.concat(props.state.shown)}>
          {(entry) => (
            <Row
              entry={entry}
              now={props.state.now}
              current={props.current}
              reread={props.reread}
            />
          )}
        </For>
        <Show when={props.state.finished.length > 0}>
          <h2 class="px-3 pt-3 pb-1 text-small font-medium text-muted-foreground">Finished</h2>
          <For each={props.state.finished}>
            {(entry) => (
              <Row
                entry={entry}
                now={props.state.now}
                current={props.current}
                reread={props.reread}
              />
            )}
          </For>
        </Show>
        <div class="px-3 pt-1">
          <Show when={props.state.fresh.length + props.state.shown.length === 0}>
            <p class="py-4 text-small text-muted-foreground">
              {props.state.nothingHere ?? "Nothing here."}
            </p>
          </Show>
          <Show when={props.state.elsewhere}>
            <p class="py-2 text-small text-muted-foreground">
              {props.state.elsewhere}{" "}
              <button type="button" class="text-link" onClick={() => props.chooseSessions([])}>
                Show all sessions
              </button>
            </p>
          </Show>
          <AwayLinks entries={props.state.away} base="/" />
          <a href="/settings" class="inline-flex min-h-11 items-center text-small text-link">
            Settings
          </a>
        </div>
      </div>
      <StartPill onSent={props.reread} />
    </aside>
  )
}

function Row(props: {
  entry: HomeEntry
  now: number
  current?: string | null
  reread: () => void
}) {
  const row = () => deskRow(props.entry, props.now)
  const back = () => backUnseen(props.entry.thread, storage)
  // Something the hub has not had says so before anything else.
  const unsent = () => notSent(row().id)
  const returnedLine = () => !props.entry.sent && !!back()
  const line = () => {
    const kept = unsent()
    if (kept) return kept
    const sent = props.entry.sent
    const returned = back()
    if (sent) return sentLine(sent, props.now)
    return returned ? backLine(returned).join(" · ") : row().line
  }
  return (
    <ShelfCard id={row().id} title={row().title} reread={props.reread}>
      <a
        draggable={false}
        href={`/thread/${encodeURIComponent(row().id)}`}
        class="desk-row"
        data-row={row().id}
        aria-current={props.current === row().id ? "true" : undefined}
      >
        <span class="row-span-2 flex self-center">
          <Orb size={24} id={row().id} state={row().orb} />
        </span>
        <span class={`truncate text-ui ${row().unread ? "font-bold" : "font-medium"}`}>
          {row().title}
        </span>
        <time class="text-right text-small text-muted-foreground tabular-nums">{row().age}</time>
        <span
          class={`truncate text-small ${unsent() ? "text-destructive" : row().sending ? "text-agent-ink" : row().old || returnedLine() ? "text-muted-foreground" : "text-foreground"}`}
          title={line()}
        >
          {line()}
        </span>
        <span
          class={`text-right text-small font-medium ${row().blocked ? "text-destructive" : "text-agent-ink"}`}
        >
          {row().alert}
        </span>
        <Show when={row().plan}>
          {(plan) => <PlanStrip plan={plan()} class="col-start-2 col-span-2" />}
        </Show>
      </a>
      <Show when={props.entry.stale && props.entry.thread.state !== "finished"}>
        <div class="px-11 pb-1">
          <NudgeButton
            thread={row().id}
            stale={props.entry.stale as Stale}
            nudge={props.entry.nudge}
          />
        </div>
      </Show>
    </ShelfCard>
  )
}
