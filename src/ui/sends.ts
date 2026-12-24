// The browser's senders, one per thread for the life of the page, and what the snackbar does
// with a send: its pill, Undo and Open.
import {
  createSender,
  localSide,
  type Pill,
  pagePart,
  replyPart,
  type Sender,
  type SenderState,
  unsentLine,
} from "@threadwrangler/core"
import { createSignal, onCleanup } from "solid-js"
import { uploadsBlocked } from "./attachments.ts"
import { goTo, movesInPlace, pageHref } from "./desk/route.ts"
import { type Drafts, draftsFor } from "./drafts.ts"
import { homeHref, panelSession } from "./panel.ts"
import { storage, transport, tray } from "./platform.ts"
import { start } from "./startDraft.ts"

// Set for the next Home, so an Undo made on a page opens the composer there.
export const OPEN_START = "threadwrangler:open-start"

const listeners = new Map<string, () => void>()
const titles = new Map<string, string>()
const senders = new Map<Drafts, Sender>()

export function senderFor(drafts: Drafts): Sender {
  const found = senders.get(drafts)
  if (found) return found
  const half = (take: () => ReturnType<typeof pagePart | typeof replyPart>) => ({
    take,
    removeSent: drafts.removeSent,
    restore: drafts.restore,
  })
  const thread = drafts.thread
  const sender = createSender({
    thread,
    title: () => titles.get(thread) ?? "",
    storage,
    transport,
    tray,
    page: localSide(
      half(() => pagePart(drafts.state())),
      () => (uploadsBlocked(thread) ? "A picture is still uploading." : null),
    ),
    reply: localSide(half(() => replyPart(drafts.state()))),
    onSent: () => listeners.get(thread)?.(),
    retryMs: 5000,
  })
  senders.set(drafts, sender)
  return sender
}

export function createPageSender(drafts: Drafts, title: () => string, onSent: () => void) {
  const sender = senderFor(drafts)
  listeners.set(drafts.thread, () => {
    titles.set(drafts.thread, title())
    onSent()
  })
  const [state, setState] = createSignal<SenderState>(sender.getSnapshot())
  // The sender outlives the page: beside the list, pages come and go in one document.
  onCleanup(sender.subscribe(() => setState(() => sender.getSnapshot())))
  return {
    ...sender,
    state,
    send() {
      titles.set(drafts.thread, title())
      return sender.send()
    },
  }
}

const [entries, setEntries] = createSignal(tray.getSnapshot())
tray.subscribe(() => setEntries(() => tray.getSnapshot()))

// Home's row says so while the hub has not had what was sent.
export const notSent = (thread: string) => unsentLine(entries(), thread, Date.now())

// Posts what an earlier page or visit left unfinished.
export function resume(): void {
  tray.reload()
  for (const e of tray.getSnapshot()) {
    if (e.kind === "batch" && e.thread) void senderFor(draftsFor(e.thread)).flush()
  }
  void start.flush()
}

// Takes a send back. Away from where it was made, the user is taken there.
export async function undoSend(pill: Pill, here: string | null): Promise<void> {
  const { entry } = pill
  if (entry.kind === "start") {
    start.bind(panelSession())
    await start.undo(entry.id)
    // Beside the list the composer is already on screen.
    if (here !== null && !movesInPlace()) {
      sessionStorage.setItem(OPEN_START, "1")
      location.assign(homeHref())
    }
    return
  }
  const thread = entry.thread as string
  await senderFor(draftsFor(thread)).undo(entry.id)
  // Too late: it stays sent, and the snackbar says so.
  const late = tray.getSnapshot().some((e) => e.id === entry.id && e.state === "late")
  if (!late && here !== thread) openThread(thread)
}

export const openThread = (id: string) => goTo(pageHref(id))

// Test seam: senders as a freshly loaded page has them.
export function forgetSends(): void {
  senders.clear()
  listeners.clear()
  titles.clear()
  for (const e of tray.getSnapshot()) tray.remove(e.id)
}
