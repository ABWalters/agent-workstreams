// The web page's half of the core's page controller (packages/core/src/page.ts): it reads the page,
// keeps it current and drops stale drafts. The composer here is in the same document, so the
// controller is given this page's own drafts and sender, and nothing to command.
import type { PageCommand } from "@threadwrangler/contract"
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
import { uploadsBlocked } from "./attachments.ts"
import type { Drafts } from "./drafts.ts"
import { adoptFolds } from "./folds.ts"
import { tell } from "./native.ts"
import { nextFrame, ports } from "./platform.ts"
import { pageSender } from "./sends.ts"
import { useStore } from "./useStore.ts"

// What a native shell that owns the composer says of its sends.
type Shell = Pick<SenderState, "outgoing" | "gone"> & {
  rejected: ReturnType<PageComposer["sender"]["getSnapshot"]>["rejected"]
}

export function createWebPage(
  thread: string,
  drafts: Drafts,
  onLive: (change: Change | "resync") => void,
  // A native shell that draws the composer also sends; it says what is on its way.
  shell: Accessor<boolean>,
  onSent: () => void,
) {
  const sender = pageSender(drafts, () => page.getSnapshot().view?.thread.title ?? "", onSent)
  const [fromShell, setFromShell] = createSignal<Shell>({
    outgoing: [],
    gone: [],
    rejected: null,
  })
  let changed = () => {}
  let hear = (_: PageCommand) => {}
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
    // A shell that owns the composer hears what the page holds, and commands it. The web draws its
    // own comment box (NativeComments), so the controller's is not passed on.
    attachPage(post) {
      hear = post
    },
    detachPage() {},
    receive(request) {
      if (!shell()) return
      if (request.type === "page.state" || request.type === "page.result") {
        tell(request.type, request.payload)
      }
    },
    uploading: () => uploadsBlocked(thread),
    send: sender.send,
    undo: sender.undo,
    // Posts what the hub has not had, else asks it to deliver again what it could not.
    async redeliver() {
      // Judged on the merged list: a send the hub did store is retried there, whatever was lost.
      const { sends } = page.getSnapshot()
      if (sends.some((s) => s.unsent)) return sender.flush()
      await sender.redeliver(
        sends.filter((s) => s.state === "undelivered" || s.unread).map((s) => s.id),
      )
    },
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
  adoptFolds(thread, page.folds)
  const snapshot = useStore(page)
  const opening = useStore(page.opening)
  onCleanup(page.start())
  createEffect(on([shell, fromShell], () => changed(), { defer: true }))
  // Time passing makes a quiet thread stale with no write to say so: read again now and then.
  const tick = setInterval(() => void page.refresh(), STALE_RECHECK_MS)
  onCleanup(() => clearInterval(tick))
  return {
    page,
    snapshot,
    opening,
    command: (command: PageCommand) => hear(command),
    fromShell: (change: Partial<Shell>) => setFromShell((held) => ({ ...held, ...change })),
  }
}
