// The web page's half of the core's page controller (packages/core/src/page.ts): it reads the page,
// keeps it current and drops stale drafts. The composer here is in the same document, so the
// controller is given this page's own drafts and sender, and nothing to command.
import {
  type Change,
  createPage,
  type PageComposer,
  type SenderState,
  STALE_RECHECK_MS,
  type TransportPort,
} from "@threadwrangler/core"
import { type Accessor, createEffect, createSignal, on, onCleanup } from "solid-js"
import { getThread } from "./api.ts"
import type { Drafts } from "./drafts.ts"
import { nextFrame, ports } from "./platform.ts"
import { senderFor } from "./sends.ts"
import { useStore } from "./useStore.ts"

type Outgoing = Pick<SenderState, "outgoing" | "gone">

export function createWebPage(
  thread: string,
  drafts: Drafts,
  onLive: (change: Change | "resync") => void,
  // A native shell that draws the composer also sends; it says what is on its way.
  shell: Accessor<boolean>,
) {
  const sender = senderFor(drafts)
  const [fromShell, setFromShell] = createSignal<Outgoing>({ outgoing: [], gone: [] })
  let changed = () => {}
  const composer: PageComposer = {
    drafts,
    sender: {
      getSnapshot: () =>
        shell() ? { ...sender.getSnapshot(), ...fromShell() } : sender.getSnapshot(),
      subscribe(listener) {
        changed = listener
        return sender.subscribe(listener)
      },
    },
    attachPage() {},
    detachPage() {},
    receive() {},
    undo: sender.undo,
    redeliver: sender.flush,
  }
  const page = createPage({
    thread,
    // The web's read gives up, so a hung one cannot outlast the loader.
    ports: {
      ...ports,
      transport: { ...ports.transport, getThread: getThread as TransportPort["getThread"] },
    },
    reply: composer,
    frame: nextFrame,
    offline: () => navigator.onLine === false,
    onLive,
  })
  const snapshot = useStore(page)
  const opening = useStore(page.opening)
  onCleanup(page.start())
  createEffect(on([shell, fromShell], () => changed(), { defer: true }))
  // Time passing makes a quiet thread stale with no write to say so: read again now and then.
  const tick = setInterval(() => void page.refresh(), STALE_RECHECK_MS)
  onCleanup(() => clearInterval(tick))
  return { page, snapshot, opening, setFromShell }
}
