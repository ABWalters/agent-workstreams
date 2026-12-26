// One thread's page, for a client that draws it itself: it reads the page, keeps it current,
// holds the drafts of its questions and speaks to the reply composer, which sends them. A view
// renders `getSnapshot()` and calls the commands.
import {
  type BlockView,
  fingerprintOf,
  isFileId,
  type PageCommand,
  type PageResponse,
  type SentSend,
} from "@threadwrangler/contract"
import { createAnswerUploads } from "./answer-uploads.ts"
import { type AttentionItem, attentionItems, undeliveredBlocks } from "./attention.ts"
import { type ChangesSnapshot, createChanges } from "./changes.ts"
import { commentKey, type Place } from "./comments.ts"
import { createDeadline } from "./deadline.ts"
import { countsOf } from "./draft-batch.ts"
import type { Compose, Counts, MessageDraft, Stored } from "./draft-shapes.ts"
import { type Closed, createFolds, foldId } from "./folds.ts"
import { type Change, coalesce, connectLive } from "./live.ts"
import type { NextThread } from "./next.ts"
import { createOpening } from "./opening.ts"
import { withAnswered, withOutgoing } from "./outgoing.ts"
import { answerDrafts } from "./page-commands.ts"
import { createPageComments } from "./page-comments.ts"
import { createPageFiles, type OpenFile } from "./page-files.ts"
import { pageState } from "./page-state.ts"
import type { Ports } from "./ports.ts"
import type { Reply } from "./reply.ts"
import type { Retrying } from "./retry-words.ts"
import { keepRows } from "./rows.ts"
import { holdsAnchor, sectionsOf } from "./sections.ts"
import type { SenderState } from "./sender.ts"
import { createStore } from "./store.ts"
import type { UploadState } from "./uploads.ts"

// The question the user asked to be taken to; `n` rises with each ask.
// `anchor` is a heading or footnote inside the block.
export type Jump = { block: string; question?: string; anchor?: string; n: number }

export type PageSnapshot = {
  // Null until the first read.
  view: PageResponse | null
  // The page's blocks, with what is on its way counted as answered.
  blocks: BlockView[]
  sends: SentSend[]
  // What needs you here, in page order. Nothing on a finished page.
  attention: AttentionItem[]
  // What is drafted here. The same object while only the reply's words change.
  drafts: Stored
  // A send is being taken or posted; why the last one failed; one the hub has not answered.
  sending: boolean
  error: string | null
  unsent: boolean
  // The last Retry: on its way, or when it ended.
  retry: Retrying
  // What the hub refused of the last send: by block, and what names no block.
  problems: { blocks: Record<string, string>; general: string[] }
  jump: Jump | null
  // The discussion being read, on a block or a piece of it.
  open: Place | null
  // What changed since the user last read the page.
  changes: ChangesSnapshot
  // The closed sections.
  folds: Closed
  // The file the reader shows over the page.
  file: OpenFile | null
  // Pictures uploading for your own answers, by answer key.
  uploads: Record<string, UploadState>
  // Stored texts the view asked for, by name; null when one could not be read.
  texts: Record<string, string | null>
}

// What the page needs of the composer that sends its drafts. The app's reply composer is one; the
// web page, whose composer is in the same document, is another.
export type PageComposer = Pick<
  Reply,
  "drafts" | "attachPage" | "detachPage" | "receive" | "send" | "undo" | "redeliver"
> & {
  // Spoken comments still being written.
  notes?: Reply["notes"]
  sender: {
    subscribe: Reply["sender"]["subscribe"]
    // What a shell refused names only each item's kind and block.
    getSnapshot(): Omit<SenderState, "rejected"> & { rejected: Refused | null }
  }
  // Pictures still uploading that the composer knows of and this controller does not.
  uploading?(): boolean
}

type Refused = Pick<Extract<PageCommand, { type: "rejected" }>, "items" | "errors">

const NO_PROBLEMS = { blocks: {}, general: [] }
const PAGE_DRAFTS = ["answers", "done", "left", "messages", "comments"] as const

export function createPage(options: {
  thread: string
  ports: Pick<Ports, "storage" | "transport" | "network" | "focus">
  reply: PageComposer
  // Drafts were dropped because what they were on has changed or gone.
  onDropped?: (count: number) => void
  frame?: (cb: () => void) => unknown
  // Whether the device is offline, for the loader to say so.
  offline?: () => boolean
  // Every write the live connection reports, and "resync" after it dropped: a client that keeps
  // more than the page current needs no second connection.
  onLive?: (change: Change | "resync") => void
}) {
  const { thread, reply, ports } = options
  const { drafts } = reply
  const opening = createOpening(options.offline ? { offline: options.offline } : {})
  let view: PageResponse | null = null
  let next: NextThread | null = null
  let typing = false
  let rejected: Extract<PageCommand, { type: "rejected" }> | null = null
  let jump: Jump | null = null
  let reads = 0
  let said = ""
  let started = false

  let comments: ReturnType<typeof createPageComments> | undefined
  const changes = createChanges((request) => ports.transport.postReads(thread, request))
  const folds = createFolds(ports.storage, thread)
  const files = createPageFiles({
    thread,
    transport: ports.transport,
    changed: () => render(),
    marked: () => void read(),
  })
  const pictures = createAnswerUploads({
    thread,
    transport: ports.transport,
    drafts,
    fingerprint: fingerprintOf,
    changed: () => render(),
  })
  let texts: Record<string, string | null> = {}
  const fetching = new Set<string>()
  // Everything a comment can be on: the page's blocks and the open file.
  const commentable = (blocks: BlockView[]) => {
    const file = files.block()
    return file ? [...blocks, file] : blocks
  }

  const needs = (blocks: BlockView[]): AttentionItem[] => {
    if (!view || view.thread.state === "finished") return []
    const unread = new Set(view.sends.filter((s) => s.unread).map((s) => s.id))
    const failed = view.undelivered.filter((id) => !unread.has(id))
    return attentionItems({
      blocks,
      drafts: drafts.getSnapshot(),
      undelivered: undeliveredBlocks(failed, view.events),
      unread: undeliveredBlocks([...unread], view.events),
    })
  }
  const attention = () => store.getSnapshot().attention

  const derive = (): PageSnapshot => {
    const sender = reply.sender.getSnapshot()
    const sends = withOutgoing(view?.sends ?? [], sender)
    const refused = rejected ?? sender.rejected
    const blocks = withAnswered(view?.blocks ?? [], sends)
    const shown = new Set(commentable(blocks).map((b) => b.id))
    const problems = { blocks: {} as Record<string, string>, general: [] as string[] }
    for (const e of refused?.errors ?? []) {
      const item = refused?.items[e.index]
      const block = item && "block" in item ? item.block : undefined
      if (block && shown.has(block)) problems.blocks[block] ??= e.error
      else problems.general.push(e.error)
    }
    return {
      view,
      blocks,
      sends,
      attention: needs(blocks),
      drafts: drafts.getSnapshot(),
      sending: sender.sending,
      error: sender.error,
      unsent: sender.unsent,
      retry: { busy: sender.retrying, at: sender.triedAt },
      problems: refused ? problems : NO_PROBLEMS,
      jump,
      open: comments?.open() ?? null,
      changes: changes.getSnapshot(),
      folds: folds.getSnapshot(),
      file: files.shown(),
      uploads: pictures.states(),
      texts,
    }
  }
  const store = createStore<PageSnapshot>(derive())

  // A comment still being written goes with Send too, once it is.
  const withSpoken = (counts: Counts) => ({
    ...counts,
    comments: counts.comments + (reply.notes?.getSnapshot().writing ?? 0),
  })
  const uploading = () => pictures.uploading() || !!reply.uploading?.()
  const asked = () =>
    attention().filter((i) => i.kind === "question" || i.kind === "action" || i.kind === "message")

  // Tells the composer what the page holds, when that has changed.
  const tell = () => {
    if (!started || !view) return
    const { sends } = store.getSnapshot()
    const payload = pageState({
      counts: withSpoken(countsOf(drafts.getSnapshot())),
      sends,
      finished: view.thread.state === "finished",
      open: asked().length,
      clear: attention().length === 0,
      next,
      hidden: typing,
      uploading: uploading(),
    })
    const text = JSON.stringify(payload)
    if (text === said) return
    said = text
    reply.receive({ v: 1, id: "page", type: "page.state", payload })
  }
  const render = () => {
    store.set(derive())
    tell()
    if (started) comments?.tell()
  }
  comments = createPageComments({
    drafts,
    blocks: () => commentable(store.getSnapshot().blocks),
    finished: () => view?.thread.state === "finished",
    box: (box) => reply.receive({ v: 1, id: "page", type: "comment.box", payload: { box } }),
    changed: (block) => {
      // A pending comment may be on a file, or on the page under the open one.
      if (block) {
        jump = { block, n: (jump?.n ?? 0) + 1 }
        if (isFileId(block)) files.open(block)
        else files.close()
      }
      render()
    },
  })
  const own = comments

  const late = createDeadline(() => void read())

  async function read() {
    const n = ++reads
    try {
      const fresh = await ports.transport.getThread(thread)
      if (n !== reads) return
      // A re-read keeps each unchanged block's object, so its view stays as it is.
      view = { ...fresh, blocks: keepRows(view?.blocks, fresh.blocks, (b) => b.id) }
      const live = [...fresh.blocks, ...(fresh.files ?? [])].map((b) => b.id)
      const dropped = drafts.dropOrphans(live) + drafts.dropStale(fresh.blocks)
      if (dropped > 0) options.onDropped?.(dropped)
      pictures.keep(fresh.blocks)
      changes.server(fresh.changes)
      changes.open(fresh.changes, fresh.thread.state === "finished")
      render()
      late.set(fresh.sends.map((s) => s.unreadIn))
      files.refresh()
      opening.arrived()
    } catch {
      // A failed first read is the loader's to show; a failed re-read keeps the page as it is.
      if (n === reads && !view) opening.fail()
    }
  }

  // The composer asks for the page's drafts and tells it what was sent, as it does a web page.
  const hear = (command: PageCommand) => {
    if (own.hear(command)) return
    if (command.type === "answer") {
      const first = asked()[0]
      if (!first) return
      jump = { block: first.block, question: first.question, n: (jump?.n ?? 0) + 1 }
      render()
    } else if (command.type === "sent") {
      render()
      void read()
    } else if (command.type === "rejected") {
      rejected = command.errors.length > 0 ? command : null
      render()
    } else {
      const refused = uploading() ? "A picture is still uploading." : null
      const result = answerDrafts(command, drafts, refused)
      if (result) reply.receive({ v: 1, id: "page", type: "page.result", payload: result })
    }
  }

  const fingerprint = (block: BlockView, question?: string) => fingerprintOf(block, question)

  return {
    thread,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    opening,
    comments: own,
    changes,
    folds,
    // Adds words of the page to the reply.
    quote(words: string) {
      reply.receive({ v: 1, id: "page", type: "reply.quote", payload: { quote: words } })
    },
    // Takes the view to a block, opening what hides it.
    show(block: string) {
      jump = { block, n: (jump?.n ?? 0) + 1 }
      render()
    },
    // Reads an attached file over the page. A box nothing was typed in does not follow.
    openFile(id: string) {
      own.close()
      files.open(id)
    },
    closeFile() {
      own.close()
      files.close()
    },
    // Reads a stored text once; the snapshot holds it. A failed one is read again when asked.
    loadText(name: string) {
      if (fetching.has(name) || texts[name]) return
      fetching.add(name)
      const done = (text: string | null) => {
        fetching.delete(name)
        texts = { ...texts, [name]: text }
        render()
      }
      void ports.transport.getAssetText(thread, name).then(done, () => done(null))
    },
    answerPictures: (block: BlockView, question?: string) => pictures.for(block, question),
    // Takes the view to a heading or footnote, opening the sections around it.
    showAnchor(id: string) {
      const block = commentable(store.getSnapshot().blocks).find((b) => holdsAnchor(b.tree, id))
      if (!block) return
      const around = [...sectionsOf(block.tree, block).byHeading.values()].filter((s) =>
        s.body.some((n) => holdsAnchor(n, id)),
      )
      folds.set(
        around.map((s) => ({ id: foldId(block.id, s), hashes: s.hashes })),
        false,
      )
      jump = { block: block.id, anchor: id, n: (jump?.n ?? 0) + 1 }
      render()
    },
    // An earlier version of the page, read only.
    archive: (id: string) => ports.transport.getArchive(thread, id),
    resolve(comment: string, resolved: boolean) {
      return ports.transport.resolveComment(thread, comment, resolved).then(() => read())
    },
    // Reads the page and keeps it current. Returns the stop.
    start() {
      started = true
      said = ""
      own.reset()
      opening.begin()
      reply.attachPage(hear, () => {})
      let held = drafts.getSnapshot()
      const offChanges = changes.subscribe(render)
      const offFolds = folds.subscribe(render)
      const offDrafts = drafts.subscribe(() => {
        const now = drafts.getSnapshot()
        // The box's words change with every key; only another box is drawn anew.
        const box = (c: Compose | null) => (c ? commentKey(c) : "")
        const changed =
          PAGE_DRAFTS.some((k) => now[k] !== held[k]) || box(now.compose) !== box(held.compose)
        held = now
        if (changed) render()
      })
      const offSender = reply.sender.subscribe(render)
      let spoken = reply.notes?.getSnapshot().notes ?? []
      const offNotes = reply.notes?.subscribe(() => {
        const now = reply.notes?.getSnapshot().notes ?? []
        // Words that have just arrived are shown, to be checked.
        const landed = spoken.find((n) => !now.includes(n))
        spoken = now
        if (landed && !own.open() && !drafts.getSnapshot().compose) {
          const { block, anchor } = landed.place
          own.show({ block, ...(anchor ? { anchor } : {}) })
        }
        render()
      })
      const reread = coalesce(() => void read(), options.frame)
      const disconnect = connectLive(
        {
          change: (change) => {
            if (change.thread === thread) reread()
            options.onLive?.(change)
          },
          resync: () => {
            reread()
            options.onLive?.("resync")
          },
        },
        ports,
      )
      render()
      void read()
      return () => {
        files.leave()
        late.clear()
        started = false
        reads++
        offDrafts()
        offChanges()
        offFolds()
        changes.dispose()
        offSender()
        offNotes?.()
        disconnect()
        opening.dispose()
        reply.detachPage()
      }
    },
    refresh: () => read(),
    retryOpening() {
      opening.retry()
      void read()
    },
    // Home's next thread that needs you, which the composer offers.
    setNext(value: NextThread | null) {
      next = value
      tell()
    },
    // Says it all again, to a composer that was not listening yet.
    announce() {
      said = ""
      tell()
    },
    // A field of the page has the keyboard: the composer steps aside.
    setTyping(on: boolean) {
      typing = on
      tell()
    },
    pick(block: BlockView, option: string, multi: boolean, question?: string) {
      drafts.pick(block.id, option, multi, question, fingerprint(block, question))
    },
    other(block: BlockView, question?: string) {
      drafts.chooseOther(block.id, question, fingerprint(block, question))
    },
    setText(block: BlockView, text: string, question?: string) {
      drafts.setAnswerText(block.id, text, question, fingerprint(block, question))
    },
    skip(block: BlockView, question?: string) {
      drafts.toggleSkip(block.id, question, fingerprint(block, question))
    },
    toggleDone(block: BlockView) {
      drafts.setDone(block.id, !drafts.getSnapshot().done.includes(block.id), fingerprint(block))
    },
    toggleLeave(block: BlockView, step: string) {
      drafts.toggleLeave(block.id, step)
    },
    // Sets or clears the decision drafted on a <Message>.
    setMessage(block: BlockView, draft: MessageDraft | null) {
      drafts.setMessage(block.id, draft, fingerprint(block))
    },
    // The page's one Send, of everything drafted.
    send: () => reply.send(),
    // Takes a held send back, or posts an undelivered one again.
    undo: (send: string) => reply.undo(send),
    retry: () => reply.redeliver(read),
  }
}

export type PageController = ReturnType<typeof createPage>
