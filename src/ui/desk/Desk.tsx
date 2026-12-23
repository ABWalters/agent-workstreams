// The wide layout: the list on the left stays; the middle shows Today or the open page, and the
// right pane what belongs to it
// (docs/design/2026-12-23-desk). The phone layout is Home.tsx and is left as it is.
import { afterLeaving, comingBack, deskList, type HomeSnapshot } from "@status-hub/core"
import { createSignal, For, onCleanup, Show } from "solid-js"
import { ActivityDot } from "../components/ActivityDot.tsx"
import { AwayList } from "../components/Away.tsx"
import { Snackbar } from "../components/Snackbar.tsx"
import { clock, Feed } from "../components/Updates.tsx"
import { Icon } from "../components/ui.tsx"
import { Page } from "../Page.tsx"
import { storage } from "../platform.ts"
import { useHome } from "../useHome.ts"
import { InDesk } from "./context.ts"
import { Hints } from "./Hints.tsx"
import { useDeskKeys } from "./keys.ts"
import { ListPane } from "./ListPane.tsx"
import { moveInPlace, openId, pageHref } from "./route.ts"
import "./desk.css"

const HIDDEN = "status-hub:desk-list-hidden"

export function Desk() {
  const { state, choose, chooseSessions, reread } = useHome()
  const [hidden, setHidden] = createSignal(storage.get(HIDDEN) === "1")
  const toggle = () => {
    storage.set(HIDDEN, hidden() ? "" : "1")
    setHidden(!hidden())
  }
  // A page that is put away hands over to its neighbour in the list.
  onCleanup(
    moveInPlace((id) => {
      const next = afterLeaving(
        deskList(state()).map((e) => e.workstream.id),
        id,
      )
      return next && next !== id ? pageHref(next) : "/"
    }),
  )
  useDeskKeys({
    ids: () => deskList(state()).map((e) => e.workstream.id),
    toggleList: toggle,
    showList: () => hidden() && toggle(),
  })
  return (
    <InDesk.Provider value={true}>
      <div class="desk" classList={{ "no-list": hidden() }}>
        <ListPane
          state={state()}
          choose={choose}
          chooseSessions={chooseSessions}
          reread={reread}
          current={openId()}
          onHide={toggle}
        />
        <Show when={hidden()}>
          <button
            type="button"
            class="desk-toggle desk-show"
            title="Show the list ([)"
            onClick={toggle}
          >
            <Icon name="chev" />
            <span class="sr-only">Show the list</span>
          </button>
        </Show>
        <main class="desk-main">
          <Show
            when={openId()}
            keyed
            fallback={<Home state={state()} chooseSessions={chooseSessions} reread={reread} />}
          >
            {(id) => <Page id={id} />}
          </Show>
        </main>
      </div>
    </InDesk.Provider>
  )
}

// Nothing open: Today, or a list of what is put away.
function Home(props: {
  state: HomeSnapshot
  chooseSessions: (ids: string[]) => void
  reread: () => void
}) {
  return (
    <>
      <ActivityDot entries={() => props.state.all} />
      <div class="desk-bar text-small text-muted-foreground">
        {new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
      </div>
      <div class="desk-column">
        <Show when={props.state.awayView} keyed fallback={<Today state={props.state} />}>
          {(view) => (
            <AwayList
              view={view}
              entries={props.state.away}
              sessions={props.state.sessions}
              picked={props.state.picked}
              onPick={props.chooseSessions}
              reread={props.reread}
            />
          )}
        </Show>
      </div>
      <Agents state={props.state} />
      <Snackbar />
    </>
  )
}

function Today(props: { state: HomeSnapshot }) {
  return (
    <>
      <h1 class="font-serif text-display font-semibold tracking-tight">
        {props.state.brief}{" "}
        <span class="font-medium text-muted-foreground">
          {props.state.counts.moving} with agent.
        </span>
      </h1>
      <div class="mt-8">
        <Feed items={props.state.feed} show={30} />
      </div>
    </>
  )
}

// What needs nothing from the user: with the agent, and coming back.
function Agents(props: { state: HomeSnapshot }) {
  return (
    <aside class="desk-pane desk-right" aria-label="With agent">
      <div class="desk-bar" />
      <div class="desk-scroll px-5 py-5">
        <h2 class="text-ui font-semibold">With agent</h2>
        <ul class="desk-list">
          <For each={props.state.moving}>
            {(e) => (
              <li>
                <a href={`/w/${encodeURIComponent(e.workstream.id)}`} class="desk-item">
                  <span class="mt-1.5 size-2 shrink-0 rounded-full bg-foreground" />
                  <span class="min-w-0 flex-1">
                    <span class="block font-medium">{e.workstream.title}</span>
                    <span class="block truncate text-small text-muted-foreground">
                      {e.workstream.summary}
                    </span>
                  </span>
                  <time class="text-small text-muted-foreground tabular-nums">
                    {clock(e.latestNote?.at ?? e.workstream.updatedAt)}
                  </time>
                </a>
              </li>
            )}
          </For>
        </ul>
        <Show when={props.state.moving.length === 0}>
          <p class="mt-2 text-small text-muted-foreground">Nothing moving.</p>
        </Show>
        <Show when={props.state.snoozed.length > 0}>
          <h2 class="mt-7 text-ui font-semibold">Coming back</h2>
          <ul class="desk-list">
            <For each={comingBack(props.state)}>
              {(back) => (
                <li>
                  <a href={`/w/${encodeURIComponent(back.id)}`} class="desk-item">
                    <span class="w-24 shrink-0 text-small text-muted-foreground">{back.when}</span>
                    <span class="min-w-0 flex-1">{back.title}</span>
                  </a>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </div>
      <Hints
        keys={[
          ["J K", "move"],
          ["↵", "open"],
          ["S", "snooze"],
          ["E", "archive"],
          ["C", "start"],
          ["Z", "undo"],
          ["[", "list"],
        ]}
      />
    </aside>
  )
}
