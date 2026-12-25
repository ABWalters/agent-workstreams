// The viewer: Home (every thread, generated from state) and one page per thread. Both
// refetch on a server `change` event, so an agent's edit shows without a reload.
import { createQueue } from "@threadwrangler/core"
import { createEffect, createMemo, onCleanup, Show } from "solid-js"
import { render } from "solid-js/web"
import { ArchivePage } from "./Archive.tsx"
import { Desk } from "./desk/Desk.tsx"
import { openId, routeId, watchHistory } from "./desk/route.ts"
import { useDesk } from "./desk/useDesk.ts"
import { Home } from "./Home.tsx"
import { registerPush } from "./native.ts"
import { Page } from "./Page.tsx"
import { Panel } from "./Panel.tsx"
import { panelSession } from "./panel.ts"
import { tabStorage } from "./platform.ts"
import { reportPresence } from "./presence.ts"
import { Settings } from "./settings/Settings.tsx"
import { leaveEarlier } from "./shelf.ts"
import "./theme.css"
import "./panel.css"

// The side panel has the same pages under /panel.
const panel = panelSession() !== null
const path = panel ? location.pathname.slice("/panel".length) || "/" : location.pathname

function App() {
  const desk = useDesk()
  onCleanup(watchHistory())
  // Home ends the walk through the queue.
  createEffect(() => {
    openId()
    const here = panel ? location.pathname.slice("/panel".length) || "/" : location.pathname
    if (here === "/") createQueue(tabStorage).end()
  })
  const arrived = routeId(path)
  const archive = new URLSearchParams(location.search).get("archive")
  if (path === "/settings") return <Settings />
  if (arrived && archive) return <ArchivePage id={arrived} archive={archive} />
  // The panel is narrow by design: never the desk, and its pages are loads of their own.
  if (panel) return arrived ? <Page id={arrived} /> : <Panel />
  return (
    <Show when={desk()} fallback={<Phone />}>
      <Desk />
    </Show>
  )
}

function Phone() {
  // "" is Home: a keyed Show needs a value to build from.
  const id = createMemo(() => openId() ?? "")
  return (
    <Show when={id()} keyed fallback={<Home />}>
      {(open) => <Page id={open} />}
    </Show>
  )
}

if (panel) document.documentElement.classList.add("panel")

// Before rendering, which records the page now shown.
leaveEarlier()
window.addEventListener("pageshow", (event: PageTransitionEvent) => {
  if (event.persisted) leaveEarlier()
})

const root = document.getElementById("app")
if (root) render(() => <App />, root)

// In the native app this asks for notification permission and registers with the hub.
registerPush()
reportPresence()

// The service worker caches the app shell for the home-screen app (public/sw.js). It needs a secure
// origin (https or localhost), so over plain http it is simply not registered.
if ("serviceWorker" in navigator && window.isSecureContext) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {})
}
