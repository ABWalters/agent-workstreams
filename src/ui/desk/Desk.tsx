// The wide layout: the list on the left, and Today with what the agents are doing beside it
// (docs/design/2026-12-23-desk). The phone layout is Home.tsx and is left as it is.
import { comingBack, type HomeSnapshot } from "@status-hub/core"
import { For, Show } from "solid-js"
import { ActivityDot } from "../components/ActivityDot.tsx"
import { AwayList } from "../components/Away.tsx"
import { Snackbar } from "../components/Snackbar.tsx"
import { clock, Feed } from "../components/Updates.tsx"
import { useHome } from "../useHome.ts"
import { ListPane } from "./ListPane.tsx"
import "./desk.css"

export function Desk() {
  const { state, choose, chooseSessions, reread } = useHome()
  return (
    <div class="desk">
      <ActivityDot entries={() => state().all} />
      <ListPane state={state()} choose={choose} chooseSessions={chooseSessions} reread={reread} />
      <main class="desk-main">
        <div class="desk-bar text-small text-muted-foreground">
          {new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}
        </div>
        <div class="desk-column">
          <Show when={state().awayView} keyed fallback={<Today state={state()} />}>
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
        </div>
      </main>
      <Agents state={state()} />
      <Snackbar />
    </div>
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
    </aside>
  )
}
