// Home: a brief headline, the workstreams behind pill tabs (needs you, moving, idle), and the
// Today rail with the latest note of each workstream.
import { createMemo, createResource, createSignal, For, onCleanup, onMount, Show } from "solid-js"
import { type DisplayKind, displayStatus } from "../hub/turn.ts"
import {
  type HomeEntry,
  type HomeResponse,
  needsYou,
  type SessionSummary,
  type Stale,
  type WorkstreamState,
} from "../shared/types.ts"
import { getHome } from "./api.ts"
import { ActivityDot } from "./components/ActivityDot.tsx"
import { AppSettings } from "./components/AppSettings.tsx"
import { NudgeButton } from "./components/NudgeButton.tsx"
import { Orb } from "./components/Orb.tsx"
import { RequestCard } from "./components/RequestCard.tsx"
import { clock, Feed, type FeedItem, type Tone } from "./components/Updates.tsx"
import { Icon, Status } from "./components/ui.tsx"
import { coalesce, connectLive } from "./live.ts"
import { STALE_RECHECK_MS } from "./nudge.ts"
import { keepRows } from "./rows.ts"
import { SessionFilter } from "./SessionFilter.tsx"
import { TopBar } from "./Shell.tsx"
import { StartPill } from "./StartPill.tsx"
import { readSeen, unseenBlocks } from "./seen.ts"
import { sentLine } from "./sent.ts"
import {
  browserStorage,
  FILTER_KEY,
  filterEntries,
  initialSessions,
  searchWith,
} from "./sessionFilter.ts"

const finished = (e: HomeEntry) => e.workstream.state === "finished"
const startedForYou = (e: HomeEntry) => !!e.workstream.request && readSeen(e.workstream.id) === null

// A tone from a status: a stored state, or a display kind (the feed uses the display kind).
export function toneOf(state: string): Tone {
  if (state === "waiting" || state === "needs" || state === "blocked") return "attention"
  if (state === "finished") return "done"
  return "neutral"
}

// The orb's motion for a display kind: waiting on you breathes, with agent swirls.
function orbStateOf(kind: DisplayKind): WorkstreamState {
  if (kind === "needs") return "waiting"
  if (kind === "agent") return "active"
  return kind
}

type Tab = "needs" | "moving" | "idle"
const TABS: { id: Tab; label: string }[] = [
  { id: "needs", label: "Needs you" },
  { id: "moving", label: "With agent" },
  { id: "idle", label: "Idle" },
]
const isTab = (hash: string): hash is Tab => TABS.some((t) => t.id === hash)

// The tab lives in the URL hash, so a reload or a shared link keeps it. Without a hash it is always
// Needs you, even when nothing waits there: the empty state says so and links to With agent.
function useTab() {
  const fromHash = (): Tab | null => {
    const hash = location.hash.slice(1)
    return isTab(hash) ? hash : null
  }
  const [chosen, setChosen] = createSignal<Tab | null>(fromHash())
  const tab = (): Tab => chosen() ?? "needs"
  const choose = (next: Tab) => {
    history.replaceState(null, "", `#${next}`)
    setChosen(next)
  }
  onMount(() => {
    const onHash = () => setChosen(fromHash())
    window.addEventListener("hashchange", onHash)
    onCleanup(() => window.removeEventListener("hashchange", onHash))
  })
  return { tab, choose }
}

export function Home() {
  const [fetched, { refetch }] = createResource<HomeResponse>(getHome)
  // A re-read keeps each unchanged row's object, so the row is not remounted.
  const home = createMemo<HomeResponse | undefined>((prev) => {
    const next = fetched()
    if (!next) return undefined
    return { ...next, home: keepRows(prev?.home, next.home, (e) => e.workstream.id) }
  })
  onMount(() => {
    // A write re-reads Home only when it can change Home's list. A lost connection always re-reads.
    const refresh = coalesce(() => void refetch())
    const off = connectLive({
      change: (change) => {
        if (change.home) refresh()
      },
      resync: refresh,
    })
    // Time passing changes which workstreams are stale, and no write says so: read again now and then.
    const tick = setInterval(() => void refetch(), STALE_RECHECK_MS)
    onCleanup(() => {
      off()
      clearInterval(tick)
    })
  })
  // The session filter: which main chats' workstreams Home shows. It applies to every tab, the
  // counts and the Today rail. The URL names it when it can; the choice is remembered per browser.
  const sessions = (): SessionSummary[] => home()?.sessions ?? []
  const [picked, setPicked] = createSignal(initialSessions(location.search, browserStorage()))
  const chooseSessions = (ids: string[]) => {
    setPicked(ids)
    const query = searchWith(location.search, ids)
    history.replaceState(null, "", `${location.pathname}${query}${location.hash}`)
    browserStorage()?.setItem(FILTER_KEY, JSON.stringify(ids))
  }
  const everyEntry = () => filterEntries(home()?.home ?? [], picked())
  // A workstream the user asked for and has not opened yet sits at the top, where its waiting card
  // was, until it is opened. After that it is a plain card in its tab.
  const fresh = () => everyEntry().filter(startedForYou)
  const entries = () => everyEntry().filter((e) => !startedForYou(e))
  const need = () => entries().filter(needsYou)
  const moving = () => entries().filter((e) => !needsYou(e) && !finished(e))
  const idle = () => entries().filter(finished)
  const { tab, choose } = useTab()
  const shown = () => (tab() === "needs" ? need() : tab() === "moving" ? moving() : idle())
  const counts = (): Record<Tab, number> => ({
    needs: need().length,
    moving: moving().length,
    idle: idle().length,
  })
  const feed = (): FeedItem[] =>
    entries()
      .flatMap((e) =>
        e.latestNote
          ? [
              {
                at: e.latestNote.at,
                tone: toneOf(displayStatus(e.workstream.state, e.turn).kind),
                text: e.latestNote.text,
                meta: e.workstream.title,
              },
            ]
          : [],
      )
      .sort((a, b) => b.at.localeCompare(a.at))

  const titleOf = (id: string) => sessions().find((s) => s.id === id)?.title
  return (
    <>
      <TopBar />
      <ActivityDot entries={() => home()?.home ?? []} />
      <div class="page-grid pb-32">
        <div class="min-w-0">
          <Brief need={need().length} moving={moving().length} />
          <Show when={fresh().length > 0}>
            <div class="mt-5 flex flex-col gap-2.5">
              <For each={fresh()}>{(entry) => <Row entry={entry} />}</For>
            </div>
          </Show>
          <For each={home()?.requests ?? []}>
            {(request) => (
              <div class="mt-5">
                <RequestCard
                  request={request}
                  onHoldEnd={() => setTimeout(() => void refetch(), 600)}
                />
              </div>
            )}
          </For>
          <div class="mt-7 flex flex-wrap items-start gap-3">
            <Tabs active={tab()} counts={counts()} onChoose={choose} />
            <SessionFilter sessions={sessions()} selected={picked()} onChange={chooseSessions} />
          </div>
          <Cards
            entries={shown()}
            empty={tab()}
            moving={moving().length}
            onChoose={choose}
            filter={picked().map((id) => titleOf(id) ?? id)}
          />
          <Show when={entries().length === 0}>
            <p class="mt-8 text-body text-muted-foreground">No workstreams yet.</p>
          </Show>
        </div>
        <aside class="rail-sticky pt-14">
          <Feed items={feed()} />
        </aside>
      </div>
      <AppSettings />
      <StartPill onSent={() => void refetch()} />
    </>
  )
}

function Brief(props: { need: number; moving: number }) {
  const first = () =>
    props.need === 0
      ? "Nothing needs you."
      : props.need === 1
        ? "1 thing needs you."
        : `${props.need} need you.`
  return (
    <div class="pt-6">
      <h1 class="font-serif text-display font-semibold tracking-tight text-foreground">
        {first()} <span class="font-medium text-muted-foreground">{props.moving} with agent.</span>
      </h1>
    </div>
  )
}

// Segmented pill tabs, as in the mail app reference: one muted track, the active pill raised.
function Tabs(props: { active: Tab; counts: Record<Tab, number>; onChoose: (tab: Tab) => void }) {
  return (
    <div role="tablist" aria-label="Workstreams" class="inline-flex rounded-pill bg-muted p-1">
      <For each={TABS}>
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
  entries: HomeEntry[]
  empty: Tab
  // How many workstreams are with the agent: the Needs you empty state links to them.
  moving: number
  onChoose: (tab: Tab) => void
  // The titles of the sessions the filter names; empty when there is no filter.
  filter: string[]
}) {
  const word = () =>
    props.empty === "needs" ? "needs you" : props.empty === "moving" ? "moving" : "idle"
  return (
    <div class="mt-5 flex flex-col gap-2.5">
      <For each={props.entries}>{(entry) => <Row entry={entry} />}</For>
      <Show when={props.entries.length === 0}>
        <div class="py-6 text-body text-muted-foreground">
          <Show
            when={props.filter.length > 0}
            fallback={
              props.empty === "needs" ? (
                <NeedsEmpty moving={props.moving} onChoose={props.onChoose} />
              ) : (
                <p>{props.empty === "moving" ? "Nothing moving." : "Nothing idle."}</p>
              )
            }
          >
            <p>
              Nothing {word()} from {props.filter.join(", ")}.
            </p>
          </Show>
        </div>
      </Show>
    </div>
  )
}

// Calm empty state for Needs you: nothing waits here, so say that and point at what is with the agent.
function NeedsEmpty(props: { moving: number; onChoose: (tab: Tab) => void }) {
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
function Row(props: { entry: HomeEntry }) {
  const w = () => props.entry.workstream
  const display = () => displayStatus(w().state, props.entry.turn)
  const blocked = () => display().kind === "blocked"
  // Blocks changed since this browser last looked at the workstream's page.
  const unseen = () => unseenBlocks(props.entry.blocks, readSeen(w().id)).length
  return (
    <a
      href={`/w/${w().id}`}
      class="flex gap-3.5 rounded-lg border border-border bg-card p-4 text-card-foreground no-underline shadow-card transition-colors hover:bg-accent"
    >
      <Tile id={w().id} state={orbStateOf(display().kind)} />
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2.5">
          <span class="truncate text-strong font-semibold">{w().title}</span>
          <Show when={blocked()}>
            <Status display={display()} />
          </Show>
          <Show when={w().request && readSeen(w().id) === null}>
            <span class="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-agent px-2.5 text-caption text-agent-ink">
              <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
              New
            </span>
          </Show>
          <Show when={unseen() > 0 && w().state !== "finished"}>
            <span class="inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap text-caption text-agent-ink">
              <span class="size-2 rounded-full bg-agent" aria-hidden="true" />
              {unseen()} updated
            </span>
          </Show>
          <Show when={props.entry.needsYou > 0 && w().state !== "finished"}>
            <span class="ml-auto inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-agent px-2.5 text-caption text-agent-ink">
              <span class="size-2 shrink-0 rounded-full bg-agent" aria-hidden="true" />
              {props.entry.needsYou} {props.entry.needsYou === 1 ? "needs" : "need"} you
            </span>
          </Show>
        </div>
        <div class="mt-1 flex items-baseline gap-3">
          <Show
            when={props.entry.sent}
            fallback={
              <p
                class="min-w-0 flex-1 truncate text-body text-muted-foreground"
                title={w().summary}
              >
                {w().summary}
              </p>
            }
          >
            {(sent) => (
              <p class="min-w-0 flex-1 truncate text-body text-agent-ink">
                {sentLine(sent(), Date.now())}
              </p>
            )}
          </Show>
          <time class="shrink-0 text-small text-muted-foreground tabular-nums">
            {clock(props.entry.latestNote?.at ?? w().updatedAt)}
          </time>
        </div>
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
