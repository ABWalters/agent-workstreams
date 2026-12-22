// The page's sender in a plain browser, where the page owns both halves of the drafts.
import { createSender, localSide, pagePart, replyPart } from "@status-hub/core"
import { createSignal, onCleanup, onMount } from "solid-js"
import { uploadsBlocked } from "./attachments.ts"
import type { Drafts } from "./drafts.ts"
import { storage, transport } from "./platform.ts"

export function createPageSender(drafts: Drafts, onSent: () => void) {
  const half = (take: () => ReturnType<typeof pagePart | typeof replyPart>) => ({
    take,
    removeSent: drafts.removeSent,
    restore: drafts.restore,
  })
  const sender = createSender({
    workstream: drafts.workstream,
    storage,
    transport,
    page: localSide(
      half(() => pagePart(drafts.state())),
      () => (uploadsBlocked(drafts.workstream) ? "A picture is still uploading." : null),
    ),
    reply: localSide(half(() => replyPart(drafts.state()))),
    onSent,
  })
  const [state, setState] = createSignal(sender.getSnapshot())
  onCleanup(sender.subscribe(() => setState(() => sender.getSnapshot())))

  // What an earlier visit left unfinished: now, and again when the network or the user is back.
  onMount(() => {
    const flush = () => {
      if (document.visibilityState !== "hidden") void sender.flush()
    }
    flush()
    window.addEventListener("online", flush)
    document.addEventListener("visibilitychange", flush)
    onCleanup(() => {
      window.removeEventListener("online", flush)
      document.removeEventListener("visibilitychange", flush)
    })
  })

  return { ...sender, state }
}
