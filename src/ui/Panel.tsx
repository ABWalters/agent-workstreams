// The side panel's list, /panel?to=<session>: Home for that one session, under a bar that names it.
// A link to a session the hub does not know says so, and offers no composer.

import { createResource, type JSX, Match, onCleanup, onMount, Switch } from "solid-js"
import { Button } from "./components/ui.tsx"
import { Home } from "./Home.tsx"
import { connectLive } from "./live.ts"
import { panelSession } from "./panel.ts"
import { transport } from "./platform.ts"
import { PanelBar } from "./Shell.tsx"

export function Panel() {
  const asked = panelSession() ?? ""
  const [session, { refetch }] = createResource(async () => {
    const found = asked ? await transport.getSession(asked) : null
    // A subagent's address shows its main chat: keep that one, so sends and links name it.
    if (found && found.id !== asked) {
      history.replaceState(null, "", `/panel?to=${encodeURIComponent(found.id)}${location.hash}`)
    }
    return found
  })
  // A session can end, or become known, while the panel stays open.
  onMount(() => {
    const again = () => void refetch()
    onCleanup(connectLive({ change: again, resync: again }))
  })
  const found = () => (session.error ? undefined : session.latest)
  return (
    <Switch>
      <Match when={found()}>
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
      <Match when={session.error}>
        <Blank title="Can’t reach the hub." text="Check that it is running, then try again.">
          <Button variant="outline" onClick={() => void refetch()}>
            Try again
          </Button>
        </Blank>
      </Match>
      <Match when={found() === null}>
        <Blank
          title="We can’t find this session."
          text="The link may be old or cut short. Ask the agent to open the panel again. You can’t write here, because we don’t know who should get the message."
        >
          <a href="/" target="_blank" rel="noreferrer" class="text-link">
            Show all workstreams
          </a>
        </Blank>
      </Match>
    </Switch>
  )
}

function Blank(props: { title: string; text: string; children: JSX.Element }) {
  return (
    <>
      <PanelBar title="Workstreams" />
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
