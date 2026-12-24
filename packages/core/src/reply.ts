// The reply composer of a shell that shows the hub's page: it owns the text, its pictures and the
// sender, and asks the page for the rest. The view only draws it.
import type { BridgeRequest, PageCommand, PageState } from "@status-hub/contract"
import { createCommentCard } from "./comment-card.ts"
import { debounced } from "./debounced.ts"
import { insertAt } from "./dictation.ts"
import { replyPart } from "./draft-batch.ts"
import { createDraftStore } from "./drafts.ts"
import type { StoragePort } from "./ports.ts"
import { createRemotePage } from "./remote-page.ts"
import { createSender, localSide } from "./sender.ts"
import { createStore } from "./store.ts"
import type { TransportPort } from "./transport.ts"
import type { Tray } from "./tray.ts"
import { createUploads, type Upload } from "./uploads.ts"

export type ReplyState = {
  // Null until the page speaks: an older hub's page keeps its own composer.
  page: PageState | null
  uploads: Upload[]
  // Why a picture could not be attached.
  problem: string | null
  // The text before the last dictation, while it can still be taken out.
  undo: string | null
}

type Transport = Pick<TransportPort, "postBatch" | "undoBatch" | "retryBatch" | "uploadAsset">

export function createReply(options: {
  workstream: string
  storage: StoragePort
  transport: Transport
  title?: () => string
  tray?: Tray
  now?: () => number
  onSent?: () => void
  retryMs?: number
}) {
  const { workstream, transport } = options
  const saved = debounced(options.storage)
  const drafts = createDraftStore(workstream, saved)
  const store = createStore<ReplyState>({ page: null, uploads: [], problem: null, undo: null })
  const state = () => store.getSnapshot()
  const set = (patch: Partial<ReplyState>) => store.set({ ...state(), ...patch })
  let reload: () => void = () => {}
  const remote = createRemotePage({ silent: () => reload() })

  const mine = localSide(
    {
      take: () => replyPart(drafts.getSnapshot()),
      removeSent: (sent) => {
        drafts.removeSent(sent)
        saved.flush()
      },
      restore: (sent) => {
        drafts.restore(sent)
        saved.flush()
      },
    },
    () => (state().uploads.length > 0 ? "A picture is still uploading." : null),
  )
  const sender = createSender({
    workstream,
    // The outbox is written at once; only typing waits.
    storage: options.storage,
    transport,
    page: remote.side,
    reply: mine,
    tray: options.tray,
    title: options.title,
    now: options.now,
    retryMs: options.retryMs,
    onSent: () => options.onSent?.(),
  })
  // The page draws the Sent card, so it is told what is on its way.
  const show = () => {
    const { outgoing, gone } = sender.getSnapshot()
    remote.tell({ type: "sent", outgoing, gone })
  }
  let shown = ""
  let marked: unknown = null
  sender.subscribe(() => {
    const { rejected, outgoing, gone } = sender.getSnapshot()
    const now = JSON.stringify([outgoing, gone])
    if (now !== shown) show()
    shown = now
    if (rejected === marked) return
    marked = rejected
    remote.tell({
      type: "rejected",
      items: rejected?.items ?? [],
      errors: rejected?.errors ?? [],
    })
  })

  const type = (text: string) => {
    if (state().undo !== null) set({ undo: null })
    drafts.setReply(text)
  }

  const uploads = createUploads({
    workstream,
    transport,
    get: state,
    set,
    images: () => drafts.getSnapshot().replyImages,
    setImages: (names) => drafts.setReplyImages(names),
  })
  const card = createCommentCard({ workstream, transport, tell: (command) => remote.tell(command) })

  const undo = async (send: string) => {
    await sender.undo(send)
    show()
  }
  const redeliver = async () => {
    if (sender.getSnapshot().unsent) return sender.flush()
    await sender.redeliver(state().page?.undelivered ?? [])
    show()
  }

  return {
    workstream,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    drafts,
    sender,
    type,
    ...uploads,
    card,
    // Puts dictated text at the caret; returns where the caret goes.
    insert(words: string, at: { start: number; end: number } | null) {
      const before = drafts.getSnapshot().reply
      const to = at ?? { start: before.length, end: before.length }
      const result = insertAt(before, to.start, to.end, words)
      drafts.setReply(result.value)
      set({ undo: before })
      return result.caret
    },
    undoDictation() {
      const before = state().undo
      if (before !== null) type(before)
    },
    send() {
      saved.flush()
      set({ undo: null })
      return sender.send()
    },
    undo,
    redeliver,
    answer: () => remote.tell({ type: "answer" }),
    comments: () => remote.tell({ type: "comments" }),
    // The page's view of the hub's web view: how to command it, and reload it if it stops answering.
    attachPage(post: (command: PageCommand) => void, again: () => void) {
      remote.attach(post)
      reload = again
    },
    detachPage() {
      remote.detach()
      card.open(null)
      set({ page: null })
    },
    receive(request: BridgeRequest) {
      if (request.type === "page.state") {
        const first = !state().page
        set({ page: request.payload })
        // A page loaded anew is given what is still owed to it.
        if (first) {
          show()
          void sender.flush()
        }
      } else if (request.type === "page.result") remote.answer(request.payload)
      else if (request.type === "comment.box") card.open(request.payload.box)
      else if (request.type === "reply.quote") {
        const reply = drafts.getSnapshot().reply
        const gap = reply && !reply.endsWith(" ") ? " " : ""
        type(`${reply}${gap}"${request.payload.quote}" `)
      } else if (request.type === "sent.undo") void undo(request.payload.send)
      else if (request.type === "sent.retry") void redeliver()
    },
    // The app is put away.
    save: saved.flush,
  }
}

export type Reply = ReturnType<typeof createReply>
