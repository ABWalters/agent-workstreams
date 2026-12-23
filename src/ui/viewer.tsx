// The viewer: Home (every workstream, generated from state) and one page per workstream. Both
// refetch on a server `change` event, so an agent's edit shows without a reload.
import { render } from "solid-js/web"
import { ArchivePage } from "./Archive.tsx"
import { Home } from "./Home.tsx"
import { registerPush } from "./native.ts"
import { Page } from "./Page.tsx"
import { Panel } from "./Panel.tsx"
import { panelSession } from "./panel.ts"
import { Settings } from "./settings/Settings.tsx"
import "./theme.css"
import "./panel.css"

// The side panel has the same pages under /panel.
const panel = panelSession() !== null
const path = panel ? location.pathname.slice("/panel".length) || "/" : location.pathname

function routeId(): string | null {
  const match = /^\/w\/([^/]+)\/?$/.exec(path)
  return match ? decodeURIComponent(match[1] ?? "") : null
}

function App() {
  const id = routeId()
  const archive = new URLSearchParams(location.search).get("archive")
  if (path === "/settings") return <Settings />
  if (id && archive) return <ArchivePage id={id} archive={archive} />
  if (id) return <Page id={id} />
  return panel ? <Panel /> : <Home />
}

if (panel) document.documentElement.classList.add("panel")

const root = document.getElementById("app")
if (root) render(() => <App />, root)

// In the native app this asks for notification permission and registers with the hub.
registerPush()

// The service worker caches the app shell for the home-screen app (public/sw.js). It needs a secure
// origin (https or localhost), so over plain http it is simply not registered.
if ("serviceWorker" in navigator && window.isSecureContext) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {})
}
