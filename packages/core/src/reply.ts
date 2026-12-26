// The reply composer of a shell that shows the hub's page: it owns the text, its pictures and the
// sender, and asks the page for the rest. The view only draws it.
import type { BridgeRequest, PageCommand, PageState } from "@threadwrangler/contract"
import { type CommentCardState, createCommentCard } from "./comment-card.ts"
import { commentKey } from "./comments.ts"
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
import { type Voice, voiceKeys } from "./voice.ts"
import { createHeldWords } from "./voice-held.ts"
import { createVoiceNotes } from "./voice-notes.ts"

export type ReplyState = {
  // Null until the page speaks: an older hub's page keeps its own composer.
  page: PageState | null
  uploads: Upload[]
  // Why a picture could not be attached.
  problem: string | null
  // The text before the last dictation, while it can still be taken out.
  undo: string | null
  // Send was asked for and waits for spoken comments to be written.
  waiting: boolean
}

type Transport = Pick<TransportPort, "postBatch" | "undoBatch" | "retryBatch" | "uploadAsset">

export function createReply(options: {
  thread: string
  storage: StoragePort
  transport: Transport
  title?: () => string
  tray?: Tray
  now?: () => number
  onSent?: () => void
  retryMs?: number
  // The server's recordings, where the client can record.
  voice?: Voice
}) {
  const { thread, transport } = options
  const saved = debounced(options.storage)
  const drafts = createDraftStore(thread, saved)
  const store = createStore<ReplyState>({
    page: null,
    uploads: [],
    problem: null,
    undo: null,
    waiting: false,
  })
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
    thread,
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
    thread,
    transport,
    get: state,
    set,
    images: () => drafts.getSnapshot().replyImages,
    setImages: (names) => drafts.setReplyImages(names),
  })
  const card = createCommentCard({
    thread,
    transport,
    tell: (command) => remote.tell(command),
    composing: () => drafts.getSnapshot().compose,
    // A recording is never dropped with its box.
    leaving: (was) => keepSpoken(was),
  })
  const notes = createVoiceNotes(drafts)
  const held = createHeldWords()
  // A box is closing with a recording. Where the app draws the page it waits under what it is
  // about; a web page's box cannot be written to once closed, so its words are held for it.
  function keepSpoken({ box, place, text, images }: CommentCardState) {
    if (!box) return false
    const key = voiceKeys.comment(thread, box.key)
    const recording = options.voice?.detach(key)
    if (!recording) return false
    if (!place) {
      held.hold(key, box.quote ? `Comment on “${box.quote}”` : "Comment", recording)
      return false
    }
    const compose = drafts.getSnapshot().compose
    if (compose && commentKey(compose) === box.key) drafts.cancelCompose()
    notes.add({ ...place, text, images }, recording)
    return true
  }
  // The open box is a place for what was held for it.
  let boxed: string | null = null
  let shut = () => {}
  card.subscribe(() => {
    const key = card.getSnapshot().box?.key ?? null
    if (key === boxed) return
    boxed = key
    shut()
    shut = key
      ? held.open(voiceKeys.comment(thread, key), (words) => void card.insert(words, null))
      : () => {}
  })

  const undo = async (send: string) => {
    await sender.undo(send)
    show()
  }
  const redeliver = async (after?: () => unknown) => {
    await sender.redeliver(state().page?.undelivered ?? [], after)
    show()
  }

  return {
    thread,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    drafts,
    sender,
    type,
    ...uploads,
    card,
    notes,
    held,
    // Your own answer's field is on screen. The close keeps its recording for it, so words that
    // arrive after something else was chosen change nothing.
    openAnswer(answer: string, into: (words: string) => void) {
      const key = voiceKeys.answer(thread, answer)
      const close = held.open(key, into)
      return () => {
        close()
        const recording = options.voice?.detach(key)
        if (recording) held.hold(key, "Your own answer", recording)
      }
    },
    // Add, tapped while the comment is still being spoken: the box closes at once. False where the
    // box has to stay open for the words, as a web page's does.
    addSpoken() {
      const was = card.getSnapshot()
      if (!was.place || !keepSpoken(was)) return false
      card.cancel()
      return true
    },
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
    async send() {
      if (state().waiting) return
      saved.flush()
      set({ undo: null })
      if (notes.getSnapshot().writing > 0) {
        set({ waiting: true })
        const written = await notes.settled()
        set({ waiting: false })
        // What could not be written is not left behind without saying so.
        if (!written) return
      }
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
