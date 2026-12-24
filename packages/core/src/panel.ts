// The side panel's controller: which session the address names, kept current. A session can end, or
// become known, while the panel stays open.
import type { KnownSession } from "@threadwrangler/contract"
import { connectLive } from "./live.ts"
import type { Ports } from "./ports.ts"
import { createStore } from "./store.ts"

export type PanelSnapshot =
  | { status: "loading" }
  // `session` is the main chat, which may not be the id asked for (a subagent's).
  | { status: "found"; session: KnownSession }
  // The hub does not know the session, or the address names none.
  | { status: "unknown" }
  // The hub could not be read, and nothing was read before.
  | { status: "offline" }

export type PanelController = ReturnType<typeof createPanel>

export function createPanel(ports: Ports, asked: string) {
  const store = createStore<PanelSnapshot>({ status: "loading" })
  let latest = 0
  async function refresh() {
    const mine = ++latest
    try {
      const session = asked ? await ports.transport.getSession(asked) : null
      // A later read has started: this answer is old.
      if (mine !== latest) return
      store.set(session ? { status: "found", session } : { status: "unknown" })
    } catch {
      // A failed re-read keeps what was here.
      if (mine === latest && store.getSnapshot().status === "loading") {
        store.set({ status: "offline" })
      }
    }
  }
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    refresh,
    // Reads the session and keeps it current. Returns the stop.
    start() {
      void refresh()
      const again = () => void refresh()
      return connectLive({ change: again, resync: again }, ports)
    },
  }
}
