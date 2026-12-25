// The side panel's list, /panel?to=<session>: Home for that one session, under a bar that names it.
// A link to a session the hub does not know says so, and offers no composer.

import { createPanel } from "@threadwrangler/core"
import { createEffect, createMemo, type JSX, Match, onCleanup, onMount, Switch } from "solid-js"
import { Button } from "./components/ui.tsx"
import { Home } from "./Home.tsx"
import { panelSession } from "./panel.ts"
import { ports } from "./platform.ts"
import { PanelBar } from "./Shell.tsx"
import { useStore } from "./useStore.ts"

export function Panel() {
  const asked = panelSession() ?? ""
  const panel = createPanel(ports, asked)
  // A subagent's address shows its main chat: keep that one, so sends and links name it. This
  // listens before the view does, so the address is right by the time Home reads it.
  onCleanup(
    panel.subscribe(() => {
      const now = panel.getSnapshot()
      if (now.status !== "found" || now.session.id === asked) return
      history.replaceState(
        null,
        "",
        `/panel?to=${encodeURIComponent(now.session.id)}${location.hash}`,
      )
    }),
  )
  const state = useStore(panel)
  onMount(() => onCleanup(panel.start()))
  // Memoised, so a re-read does not remount Home.
  const status = createMemo(() => state().status)
  const session = () => {
    const now = state()
    return now.status === "found" ? now.session : undefined
  }
  return (
    <Switch>
      <Match when={session()}>
        {(s) => (
          <>
            <PanelBar
              title={s().title}
              sub={s().status === "gone" ? "Session ended" : s().project}
            />
            <Home session={s()} />
          </>
        )}
      </Match>
      <Match when={status() === "offline"}>
        <Blank title="Can’t reach the server." text="Check that it is running, then try again.">
          <Button variant="outline" onClick={() => void panel.refresh()}>
            Try again
          </Button>
        </Blank>
      </Match>
      <Match when={status() === "unknown"}>
        <Blank
          title="We can’t find this session."
          text="The link may be old or cut short. Ask the agent to open the panel again. You can’t write here, because we don’t know who should get the message."
        >
          <a href="/" target="_blank" rel="noreferrer" class="text-link">
            Show all threads
          </a>
        </Blank>
      </Match>
    </Switch>
  )
}

function Blank(props: { title: string; text: string; children: JSX.Element }) {
  return (
    <>
      <PanelBar title="Threadwrangler" />
      <div class="page-grid">
        <div class="min-w-0">
          <h1 class="pt-4 font-serif text-title font-semibold text-foreground">{props.title}</h1>
          <p class="mt-2 mb-5 text-body text-muted-foreground">{props.text}</p>
          {props.children}
        </div>
      </div>
    </>
  )
}
