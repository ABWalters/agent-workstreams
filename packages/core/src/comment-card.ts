// The comment box a shell draws for its page. The page says what is being commented on; the text,
// pictures and dictation are held here and copied back to the page, which keeps them.

import type { CommentBox, PageCommand } from "@threadwrangler/contract"
import { commentKey } from "./comments.ts"
import { insertAt } from "./dictation.ts"
import type { Compose } from "./draft-shapes.ts"
import { createStore } from "./store.ts"
import type { TransportPort } from "./transport.ts"
import { createUploads, type UploadState } from "./uploads.ts"

export type CommentCardState = UploadState & {
  box: CommentBox | null
  text: string
  images: string[]
  // The text before the last dictation, while it can still be taken out.
  undo: string | null
  // What the box is on, where the app draws the page itself. A spoken comment can then wait there
  // for its words, so the box need not stay open.
  place: Compose | null
}

const CLOSED: CommentCardState = {
  box: null,
  text: "",
  images: [],
  uploads: [],
  problem: null,
  undo: null,
  place: null,
}

export function createCommentCard(options: {
  thread: string
  transport: Pick<TransportPort, "uploadAsset">
  tell: (command: PageCommand) => void
  // The page's box as the app's own drafts hold it.
  composing: () => Compose | null
  // The box is about to close or be replaced, with what it held.
  leaving?: (was: CommentCardState) => void
}) {
  const store = createStore<CommentCardState>(CLOSED)
  const state = () => store.getSnapshot()
  const set = (change: Partial<CommentCardState>) => store.set({ ...state(), ...change })

  // What is in the box, copied to the page as it changes.
  const write = (change: { text?: string; images?: string[] }) => {
    set(change)
    const { box, text, images } = state()
    if (box) options.tell({ type: "comment.text", key: box.key, text, images })
  }
  const uploads = createUploads({
    thread: options.thread,
    transport: options.transport,
    get: state,
    set,
    images: () => state().images,
    setImages: (images) => write({ images }),
  })

  const ready = () => {
    const s = state()
    return !!s.box && s.uploads.length === 0 && (s.text.trim() !== "" || s.images.length > 0)
  }

  return {
    ...uploads,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    ready,
    // What the page says: the same box again changes only its words and where it points.
    open(box: CommentBox | null) {
      if (box && state().box?.key === box.key) return set({ box })
      if (state().box) options.leaving?.(state())
      if (!box) return store.set(CLOSED)
      // A web page's box is not in these drafts, or an old one of another box is.
      const compose = options.composing()
      const place = compose && commentKey(compose) === box.key ? compose : null
      store.set({ ...CLOSED, box, text: box.text, images: box.images, place })
    },
    type(text: string) {
      set({ undo: null })
      write({ text })
    },
    // Puts dictated text at the caret; returns where the caret goes.
    insert(words: string, at: { start: number; end: number } | null) {
      const before = state().text
      const to = at ?? { start: before.length, end: before.length }
      const result = insertAt(before, to.start, to.end, words)
      set({ undo: before })
      write({ text: result.value })
      return result.caret
    },
    undoDictation() {
      const before = state().undo
      if (before === null) return
      set({ undo: null })
      write({ text: before })
    },
    add() {
      const { box, text, images } = state()
      if (!box || !ready()) return
      options.tell({ type: "comment.add", key: box.key, text, images })
      store.set(CLOSED)
    },
    cancel() {
      const { box } = state()
      if (box) options.tell({ type: "comment.close", key: box.key })
      store.set(CLOSED)
    },
  }
}

export type CommentCard = ReturnType<typeof createCommentCard>
