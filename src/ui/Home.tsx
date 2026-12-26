// Home: a brief headline, the threads behind pill tabs (You, Agent), and the
// Today rail with the latest note of each thread. A view over the core's Home controller
// (packages/core/src/home.ts): what Home shows and does is decided there.

import type { HomeEntry, KnownSession, Stale, ThreadState } from "@threadwrangler/contract"
import {
  backLine,
  backUnseen,
  HOME_TABS,
  type HomeSnapshot,
  type HomeTab,
  rowModel,
  withStarting,
} from "@threadwrangler/core"
import { For, Show } from "solid-js"
import { ActivityDot } from "./components/ActivityDot.tsx"
import { AwayLinks, AwayList, AwayRow } from "./components/Away.tsx"
import { NudgeButton } from "./components/NudgeButton.tsx"
import { Orb } from "./components/Orb.tsx"
import { RequestCard } from "./components/RequestCard.tsx"
import { ShelfCard } from "./components/ShelfCard.tsx"
import { ShelfIcon } from "./components/ShelfIcon.tsx"
import { Snackbar } from "./components/Snackbar.tsx"
import { clock, Feed } from "./components/Updates.tsx"
import { Icon, Status } from "./components/ui.tsx"
import { pageHref } from "./panel.ts"
import { storage } from "./platform.ts"
import { SessionFilter } from "./SessionFilter.tsx"
import { TopBar } from "./Shell.tsx"
import { StartPill } from "./StartPill.tsx"
import { notSent } from "./sends.ts"
import { state as start } from "./startDraft.ts"
import { useHome } from "./useHome.ts"
import "./shelf.css"
import { PlanStrip } from "./Plan.tsx"

// `session` is the side panel's: the same Home, filtered to that one session, with its pills and
// composer. The panel draws its own bar, and has no rail, filter or settings.
export function Home(props: { session?: KnownSession }) {
  const only = props.session?.id ?? null
  const { state, choose, chooseSessions, reread } = useHome(only)
  const away = () => state().awayView
  const rail = () => !only && state().feed.length > 0
  const nothing = () =>
    !!only &&
    !state().loading &&
    state().empty &&
    state().fresh.length === 0 &&
    state().requests.length === 0
  return (
    <>
      <Show when={!only}>
        <TopBar />
        <ActivityDot entries={() => state().all} />
      </Show>
      <div class="page-grid home-grid pb-32" classList={{ "with-rail": rail() }}>
        <div class="min-w-0">
          <Show when={!only && away()} keyed>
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
          <Show when={nothing()}>
            <h1 class="pt-6 font-serif text-title font-semibold text-foreground">
              Nothing here yet.
            </h1>
            <p class="mt-2 text-body text-muted-foreground">
              Write what you want done. This session starts a thread for it, and it shows here.
            </p>
          </Show>
          <Show when={(only || !away()) && !nothing()}>
            <Brief text={state().brief} moving={state().counts.moving} />
            <Show when={state().fresh.length > 0}>
              <div class="mt-5 flex flex-col gap-2.5">
                <For each={state().fresh}>
                  {(entry) => <Row entry={entry} now={state().now} reread={reread} />}
                </For>
              </div>
            </Show>
            <For
              each={withStarting(state().requests, start(), state().now).filter(
                (r) => !only || r.to === only,
              )}
            >
              {(request) => (
                <div class="mt-5">
                  <RequestCard request={request} reread={reread} />
                </div>
              )}
            </For>
            <Show
              when={only}
              fallback={
                <SessionFilter
                  sessions={state().sessions}
                  selected={state().picked}
                  onChange={chooseSessions}
                  count={state().count}
                >
                  <Tabs active={state().tab} counts={state().counts} onChoose={choose} />
                </SessionFilter>
              }
            >
              <div class="mt-5">
                <Tabs
                  active={away() ? null : state().tab}
                  counts={state().counts}
                  onChoose={choose}
                  snoozed={{ count: state().snoozed.length, on: away() === "snoozed" }}
                />
              </div>
            </Show>
            <Show
              when={away()}
              fallback={<Cards state={state()} onChoose={choose} reread={reread} />}
            >
              <div class="mt-5 flex flex-col gap-2.5">
                <For
                  each={away() === "snoozed" ? state().snoozed : state().archived}
                  fallback={<p class="py-6 text-body text-muted-foreground">Nothing {away()}.</p>}
                >
                  {(entry) => <AwayRow entry={entry} reread={reread} />}
                </For>
              </div>
            </Show>
            <Show when={state().elsewhere}>
              <p class="mt-2 flex min-h-11 flex-wrap items-center gap-x-3.5 text-small text-muted-foreground">
                {state().elsewhere}
                <button type="button" class="text-link" onClick={() => chooseSessions([])}>
                  Show all sessions
                </button>
              </p>
            </Show>
            <AwayLinks entries={state().away} snoozed={!only} />
            <Show when={state().empty && !only}>
              <p class="mt-8 text-body text-muted-foreground">No threads yet.</p>
            </Show>
          </Show>
          <Show when={!only}>
            <p class="mt-6">
              <a href="/settings" class="inline-flex min-h-11 items-center text-small text-link">
                Settings
              </a>
            </p>
          </Show>
        </div>
        <Show when={rail()}>
          <aside class="rail-sticky pt-14">
            <Feed items={state().feed} />
          </aside>
        </Show>
      </div>
      <Show when={props.session?.status !== "gone"} fallback={<Ended />}>
        <StartPill onSent={reread} />
      </Show>
      <Snackbar anchor={() => document.querySelector<HTMLElement>(".start-box") ?? undefined} />
    </>
  )
}

// A session that ended takes no new work; what it made stays readable and answerable.
function Ended() {
  return (
    <div class="start-dock">
      <div>
        <div class="start-box rounded-lg border border-border bg-card p-4" role="status">
          <b class="text-ui font-semibold text-foreground">This session has ended.</b>
          <p class="mt-0.5 text-small text-muted-foreground">
            It can’t take new work. You can still read its threads.
          </p>
        </div>
      </div>
    </div>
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
export function Tabs(props: {
  active: HomeTab | null
  counts: Record<HomeTab, number>
  onChoose: (tab: HomeTab) => void
  // The side panel's fourth pill. Its tabs are short, so all of them fit 360 px.
  snoozed?: { count: number; on: boolean }
}) {
  return (
    <div
      role="tablist"
      aria-label="Threads"
      class="inline-flex max-w-full overflow-x-auto rounded-pill bg-muted p-1"
    >
      <For each={HOME_TABS}>
        {(t) => (
          <button
            type="button"
            role="tab"
            aria-selected={props.active === t.id}
            onClick={() => props.onChoose(t.id)}
            class={pill(props.active === t.id, !!props.snoozed)}
          >
            {t.label}
            <span class="tabular-nums text-muted-foreground">{props.counts[t.id]}</span>
          </button>
        )}
      </For>
      <Show when={props.snoozed}>
        {(s) => (
          <a
            href="#snoozed"
            role="tab"
            aria-selected={s().on}
            class={`${pill(s().on, true)} no-underline`}
          >
            Snoozed
            <span class="tabular-nums text-muted-foreground">{s().count}</span>
          </a>
        )}
      </Show>
    </div>
  )
}

const pill = (on: boolean, tight: boolean) =>
  `inline-flex h-8 shrink-0 items-center rounded-pill text-small font-medium cursor-pointer ${
    tight ? "gap-1.5 px-3" : "gap-2 px-3.5"
  } ${on ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground"}`

function Cards(props: {
  state: HomeSnapshot
  onChoose: (tab: HomeTab) => void
  reread: () => void
}) {
  return (
    <div class="mt-5 flex flex-col gap-2.5">
      <For each={props.state.shown}>
        {(entry) => <Row entry={entry} now={props.state.now} reread={props.reread} />}
      </For>
      <Show when={props.state.shown.length === 0}>
        <div class="py-6 text-body text-muted-foreground">
          <Show
            when={props.state.nothingHere}
            fallback={
              props.state.tab === "needs" ? (
                <NeedsEmpty moving={props.state.counts.moving} onChoose={props.onChoose} />
              ) : (
                <p>Nothing moving.</p>
              )
            }
          >
            <p class="break-words">{props.state.nothingHere}</p>
          </Show>
        </div>
      </Show>
      <Show when={props.state.finished.length > 0}>
        <section class="mt-3 flex flex-col gap-2.5" aria-labelledby="finished-heading">
          <h2 id="finished-heading" class="text-small font-medium text-muted-foreground">
            Finished
          </h2>
          <For each={props.state.finished}>
            {(entry) => <Row entry={entry} now={props.state.now} reread={props.reread} />}
          </For>
        </section>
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

// One thread: the whole card is the link and the hover surface. The title (with its status, badges
// and the status line's age), then the status line, clamped to two lines.
function Row(props: { entry: HomeEntry; now: number; reread: () => void }) {
  const w = () => props.entry.thread
  const card = () => rowModel(props.entry, props.now)
  const back = () => backUnseen(w(), storage)
  return (
    <ShelfCard id={w().id} title={w().title} reread={props.reread}>
      <a
        draggable={false}
        href={pageHref(w().id)}
        class="home-card flex gap-3.5 rounded-lg border border-border bg-card p-4 text-card-foreground no-underline shadow-card transition-colors hover:bg-accent"
      >
        <Tile id={w().id} state={card().orb} />
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2.5">
            <span class="row-title truncate text-strong font-semibold">{w().title}</span>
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
            <span class="ml-auto flex shrink-0 items-center gap-2.5 self-start">
              <Show when={card().needs}>
                <span class="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-agent px-2.5 text-caption text-agent-ink">
                  <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
                  {/* The narrow side panel shows the number alone. */}
                  <span>
                    {props.entry.needsYou}
                    <span class="row-need-words">{card().needs?.replace(/^\d+/, "")}</span>
                  </span>
                </span>
              </Show>
              <time data-time class="text-small text-muted-foreground tabular-nums">
                {card().age}
              </time>
            </span>
          </div>
          <Show when={notSent(w().id)}>
            {(line) => <p class="mt-1 truncate text-body text-destructive">{line()}</p>}
          </Show>
          <Show when={!notSent(w().id)}>
            <p
              class="mt-1 line-clamp-2 break-words text-body"
              classList={{
                "text-agent-ink": card().sending,
                "text-muted-foreground": card().old,
                "text-foreground": !card().sending && !card().old,
              }}
              title={card().line}
            >
              {card().line}
            </p>
          </Show>
          <Show when={card().plan}>{(plan) => <PlanStrip plan={plan()} class="mt-2" />}</Show>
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
                thread={w().id}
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

// The thread's own grain orb, in its state's motion.
function Tile(props: { id: string; state: ThreadState }) {
  return (
    <span class="mt-px flex shrink-0 items-center justify-center">
      <Orb size={32} id={props.id} state={props.state} />
    </span>
  )
}
