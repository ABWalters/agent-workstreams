// Home: a brief headline, the workstreams behind pill tabs (needs you, moving, idle), and the
// Today rail with the latest note of each workstream. A view over the core's Home controller
// (packages/core/src/home.ts): what Home shows and does is decided there.

import type { HomeEntry, Stale, WorkstreamState } from "@status-hub/contract"
import {
  backLine,
  backUnseen,
  createHome,
  HOME_TABS,
  type HomeController,
  type HomeSnapshot,
  type HomeTab,
  rowModel,
  searchWith,
  sentLine,
  withStarting,
} from "@status-hub/core"
import { For, onCleanup, onMount, Show } from "solid-js"
import { ActivityDot } from "./components/ActivityDot.tsx"
import { AwayLinks, AwayList } from "./components/Away.tsx"
import { NudgeButton } from "./components/NudgeButton.tsx"
import { Orb } from "./components/Orb.tsx"
import { RequestCard } from "./components/RequestCard.tsx"
import { ShelfCard } from "./components/ShelfCard.tsx"
import { ShelfIcon } from "./components/ShelfIcon.tsx"
import { Snackbar } from "./components/Snackbar.tsx"
import { clock, Feed } from "./components/Updates.tsx"
import { Icon, Status } from "./components/ui.tsx"
import { nextFrame, ports, storage } from "./platform.ts"
import { SessionFilter } from "./SessionFilter.tsx"
import { TopBar } from "./Shell.tsx"
import { StartPill } from "./StartPill.tsx"
import { notSent } from "./sends.ts"
import { showCarried } from "./shelf.ts"
import { state as start } from "./startDraft.ts"
import { useStore } from "./useStore.ts"
import "./shelf.css"

// The controller, with the address bar kept in step: the tab and the filter live in the URL.
function useHome() {
  const home = createHome(ports, location, nextFrame)
  const state = useStore(home)
  onMount(() => {
    const onHash = () => {
      home.navigate(location.hash)
      // A list of its own starts at the top.
      if (state().awayView) window.scrollTo?.(0, 0)
    }
    window.addEventListener("hashchange", onHash)
    const stop = home.start()
    showCarried(home.refresh)
    onCleanup(() => {
      window.removeEventListener("hashchange", onHash)
      stop()
    })
  })
  const choose = (tab: HomeTab) => {
    history.replaceState(null, "", `#${tab}`)
    home.choose(tab)
  }
  const chooseSessions = (ids: string[]) => {
    const query = searchWith(location.search, ids)
    history.replaceState(null, "", `${location.pathname}${query}${location.hash}`)
    home.chooseSessions(ids)
  }
  return { state, choose, chooseSessions, reread: home.refresh as HomeController["refresh"] }
}

export function Home() {
  const { state, choose, chooseSessions, reread } = useHome()
  return (
    <>
      <TopBar />
      <ActivityDot entries={() => state().all} />
      <div class="page-grid home-grid pb-32" classList={{ "with-rail": state().feed.length > 0 }}>
        <div class="min-w-0">
          <Show when={state().awayView} keyed>
            {(view) => (
              <AwayList
                view={view}
                entries={state().away}
                sessions={state().sessions}
                picked={state().picked}
                onPick={chooseSessions}
                reread={reread}
              />
            )}
          </Show>
          <Show when={!state().awayView}>
            <Brief text={state().brief} moving={state().counts.moving} />
            <Show when={state().fresh.length > 0}>
              <div class="mt-5 flex flex-col gap-2.5">
                <For each={state().fresh}>{(entry) => <Row entry={entry} reread={reread} />}</For>
              </div>
            </Show>
            <For each={withStarting(state().requests, start())}>
              {(request) => (
                <div class="mt-5">
                  <RequestCard request={request} />
                </div>
              )}
            </For>
            <SessionFilter
              sessions={state().sessions}
              selected={state().picked}
              onChange={chooseSessions}
              count={state().count}
            >
              <Tabs active={state().tab} counts={state().counts} onChoose={choose} />
            </SessionFilter>
            <Cards state={state()} onChoose={choose} reread={reread} />
            <Show when={state().elsewhere}>
              <p class="mt-2 flex min-h-11 flex-wrap items-center gap-x-3.5 text-small text-muted-foreground">
                {state().elsewhere}
                <button type="button" class="text-link" onClick={() => chooseSessions([])}>
                  Show all sessions
                </button>
              </p>
            </Show>
            <AwayLinks entries={state().away} />
            <Show when={state().empty}>
              <p class="mt-8 text-body text-muted-foreground">No workstreams yet.</p>
            </Show>
          </Show>
          <p class="mt-6">
            <a href="/settings" class="inline-flex min-h-11 items-center text-small text-link">
              Settings
            </a>
          </p>
        </div>
        <Show when={state().feed.length > 0}>
          <aside class="rail-sticky pt-14">
            <Feed items={state().feed} />
          </aside>
        </Show>
      </div>
      <StartPill onSent={reread} />
      <Snackbar anchor={() => document.querySelector<HTMLElement>(".start-box") ?? undefined} />
    </>
  )
}

function Brief(props: { text: string; moving: number }) {
  return (
    <div class="pt-6">
      <h1 class="font-serif text-display font-semibold tracking-tight text-foreground">
        {props.text}{" "}
        <span class="font-medium text-muted-foreground">{props.moving} with agent.</span>
      </h1>
    </div>
  )
}

// Segmented pill tabs, as in the mail app reference: one muted track, the active pill raised.
function Tabs(props: {
  active: HomeTab
  counts: Record<HomeTab, number>
  onChoose: (tab: HomeTab) => void
}) {
  return (
    <div role="tablist" aria-label="Workstreams" class="inline-flex rounded-pill bg-muted p-1">
      <For each={HOME_TABS}>
        {(t) => (
          <button
            type="button"
            role="tab"
            aria-selected={props.active === t.id}
            onClick={() => props.onChoose(t.id)}
            class={`inline-flex h-8 items-center gap-2 rounded-pill px-3.5 text-small font-medium cursor-pointer ${
              props.active === t.id
                ? "bg-card text-foreground shadow-card"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
            <span class="tabular-nums text-muted-foreground">{props.counts[t.id]}</span>
          </button>
        )}
      </For>
    </div>
  )
}

function Cards(props: {
  state: HomeSnapshot
  onChoose: (tab: HomeTab) => void
  reread: () => void
}) {
  return (
    <div class="mt-5 flex flex-col gap-2.5">
      <For each={props.state.shown}>{(entry) => <Row entry={entry} reread={props.reread} />}</For>
      <Show when={props.state.shown.length === 0}>
        <div class="py-6 text-body text-muted-foreground">
          <Show
            when={props.state.nothingHere}
            fallback={
              props.state.tab === "needs" ? (
                <NeedsEmpty moving={props.state.counts.moving} onChoose={props.onChoose} />
              ) : (
                <p>{props.state.tab === "moving" ? "Nothing moving." : "Nothing idle."}</p>
              )
            }
          >
            <p class="break-words">{props.state.nothingHere}</p>
          </Show>
        </div>
      </Show>
    </div>
  )
}

// Calm empty state for Needs you: nothing waits here, so say that and point at what is with the agent.
function NeedsEmpty(props: { moving: number; onChoose: (tab: HomeTab) => void }) {
  return (
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p>Nothing needs you.</p>
      <Show when={props.moving > 0}>
        <button
          type="button"
          onClick={() => props.onChoose("moving")}
          class="inline-flex min-h-11 items-center gap-1 text-foreground underline-offset-4 hover:underline cursor-pointer"
        >
          {props.moving} with the agent
          <Icon name="chev" class="size-4" />
        </button>
      </Show>
    </div>
  )
}

// One workstream: the whole card is the link and the hover surface. Two lines: the title (with its
// status and badges) and the summary, clamped to one line. Time sits at the end of the summary.
function Row(props: { entry: HomeEntry; reread: () => void }) {
  const w = () => props.entry.workstream
  const card = () => rowModel(props.entry)
  const back = () => backUnseen(w(), storage)
  return (
    <ShelfCard id={w().id} title={w().title} reread={props.reread}>
      <a
        draggable={false}
        href={`/w/${w().id}`}
        class="flex gap-3.5 rounded-lg border border-border bg-card p-4 text-card-foreground no-underline shadow-card transition-colors hover:bg-accent"
      >
        <Tile id={w().id} state={card().orb} />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2.5">
            <span class="truncate text-strong font-semibold">{w().title}</span>
            <Show when={card().blocked}>
              <Status display={card().display} />
            </Show>
            <Show when={card().isNew}>
              <span class="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-agent px-2.5 text-caption text-agent-ink">
                <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
                New
              </span>
            </Show>
            <Show when={card().updated}>
              <span class="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap text-caption text-agent-ink">
                <span class="size-2 rounded-full bg-agent" aria-hidden="true" />
                {card().updated}
              </span>
            </Show>
            <Show when={card().needs}>
              <span class="ml-auto inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-agent px-2.5 text-caption text-agent-ink">
                <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
                {card().needs}
              </span>
            </Show>
          </div>
          <div class="mt-1 flex items-baseline gap-3">
            <Show when={notSent(w().id)}>
              {(line) => <p class="min-w-0 flex-1 truncate text-body text-destructive">{line()}</p>}
            </Show>
            <Show
              when={!notSent(w().id) && props.entry.sent}
              fallback={
                <Show when={!notSent(w().id)}>
                  <p
                    class="min-w-0 flex-1 truncate text-body text-muted-foreground"
                    title={w().summary}
                  >
                    {w().summary}
                  </p>
                </Show>
              }
            >
              {(sent) => (
                <p class="min-w-0 flex-1 truncate text-body text-agent-ink">
                  {sentLine(sent(), Date.now())}
                </p>
              )}
            </Show>
            <time data-time class="shrink-0 text-small text-muted-foreground tabular-nums">
              {clock(props.entry.latestNote?.at ?? w().updatedAt)}
            </time>
          </div>
          <Show when={back()}>
            {(b) => (
              <p class="mt-1.5 flex items-center gap-1.5 text-small text-foreground">
                <ShelfIcon name={b().from === "archive" ? "box" : "clock"} />
                {backLine(b())[0]}
                <span class="text-muted-foreground">· {backLine(b())[1]}</span>
              </p>
            )}
          </Show>
          <Show when={props.entry.stale && w().state !== "finished"}>
            <div class="mt-1.5">
              <NudgeButton
                workstream={w().id}
                stale={props.entry.stale as Stale}
                nudge={props.entry.nudge}
              />
            </div>
          </Show>
        </div>
      </a>
    </ShelfCard>
  )
}

// The workstream's own grain orb, in its state's motion.
function Tile(props: { id: string; state: WorkstreamState }) {
  return (
    <span class="mt-px flex shrink-0 items-center justify-center">
      <Orb size={32} id={props.id} state={props.state} />
    </span>
  )
}
