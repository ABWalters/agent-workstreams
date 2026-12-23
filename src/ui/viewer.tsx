// The viewer: Home (every workstream, generated from state) and one page per workstream. Both
// refetch on a server `change` event, so an agent's edit shows without a reload.
import { Show } from "solid-js"
import { render } from "solid-js/web"
import { ArchivePage } from "./Archive.tsx"
import { Desk } from "./desk/Desk.tsx"
import { useDesk } from "./desk/useDesk.ts"
import { Home } from "./Home.tsx"
import { registerPush } from "./native.ts"
import { Page } from "./Page.tsx"
import { reportPresence } from "./presence.ts"
import { Settings } from "./settings/Settings.tsx"
import "./theme.css"

function routeId(): string | null {
  const match = /^\/w\/([^/]+)\/?$/.exec(location.pathname)
  return match ? decodeURIComponent(match[1] ?? "") : null
}

function App() {
  const desk = useDesk()
  const id = routeId()
  const archive = new URLSearchParams(location.search).get("archive")
  if (location.pathname === "/settings") return <Settings />
  if (id && archive) return <ArchivePage id={id} archive={archive} />
  if (id) return <Page id={id} />
  return (
    <Show when={desk()} fallback={<Home />}>
      <Desk />
    </Show>
  )
}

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
