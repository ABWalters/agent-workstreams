// The list that stays: brand, tabs, one compact row per workstream and the start composer.
import type { HomeEntry, Stale } from "@status-hub/contract"
import {
  backLine,
  backUnseen,
  clock,
  deskList,
  deskRow,
  type HomeSnapshot,
  type HomeTab,
  sentLine,
  withStarting,
} from "@status-hub/core"
import { createEffect, For, on, Show } from "solid-js"
import { AwayLinks } from "../components/Away.tsx"
import { NudgeButton } from "../components/NudgeButton.tsx"
import { Orb } from "../components/Orb.tsx"
import { RequestCard } from "../components/RequestCard.tsx"
import { ShelfCard } from "../components/ShelfCard.tsx"
import { Icon } from "../components/ui.tsx"
import { Tabs } from "../Home.tsx"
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
  const list = () => deskList(props.state)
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
    <aside class="desk-pane desk-left" aria-label="Workstreams">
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
              <RequestCard request={request} />
            </div>
          )}
        </For>
        <For each={list()}>
          {(entry) => <Row entry={entry} current={props.current} reread={props.reread} />}
        </For>
        <div class="px-3 pt-1">
          <Show when={list().length === 0}>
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

function Row(props: { entry: HomeEntry; current?: string | null; reread: () => void }) {
  const row = () => deskRow(props.entry)
  const back = () => backUnseen(props.entry.workstream, storage)
  // Something the hub has not had says so before anything else.
  const unsent = () => notSent(row().id)
  const line = () => {
    const kept = unsent()
    if (kept) return kept
    const sent = props.entry.sent
    const returned = back()
    if (sent) return sentLine(sent, Date.now())
    return returned ? backLine(returned).join(" · ") : row().line
  }
  return (
    <ShelfCard id={row().id} title={row().title} reread={props.reread}>
      <a
        draggable={false}
        href={`/w/${encodeURIComponent(row().id)}`}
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
        <time class="text-right text-small text-muted-foreground tabular-nums">
          {clock(row().at)}
        </time>
        <span
          class={`truncate text-small ${unsent() ? "text-destructive" : row().sending ? "text-agent-ink" : "text-muted-foreground"}`}
          title={line()}
        >
          {line()}
        </span>
        <span
          class={`text-right text-small font-medium ${row().blocked ? "text-destructive" : "text-agent-ink"}`}
        >
          {row().alert}
        </span>
      </a>
      <Show when={props.entry.stale && props.entry.workstream.state !== "finished"}>
        <div class="px-11 pb-1">
          <NudgeButton
            workstream={row().id}
            stale={props.entry.stale as Stale}
            nudge={props.entry.nudge}
          />
        </div>
      </Show>
    </ShelfCard>
  )
}
