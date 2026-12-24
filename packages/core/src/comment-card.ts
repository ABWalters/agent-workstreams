// The comment box a shell draws for its page. The page says what is being commented on; the text,
// pictures and dictation are held here and copied back to the page, which keeps them.
import type { CommentBox, PageCommand } from "@status-hub/contract"
import { insertAt } from "./dictation.ts"
import { createStore } from "./store.ts"
import type { TransportPort } from "./transport.ts"
import { createUploads, type UploadState } from "./uploads.ts"

export type CommentCardState = UploadState & {
  box: CommentBox | null
  text: string
  images: string[]
  // The text before the last dictation, while it can still be taken out.
  undo: string | null
}

const CLOSED: CommentCardState = {
  box: null,
  text: "",
  images: [],
  uploads: [],
  problem: null,
  undo: null,
}

export function createCommentCard(options: {
  workstream: string
  transport: Pick<TransportPort, "uploadAsset">
  tell: (command: PageCommand) => void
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
    workstream: options.workstream,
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
      if (!box) return store.set(CLOSED)
      if (state().box?.key === box.key) return set({ box })
      store.set({ ...CLOSED, box, text: box.text, images: box.images })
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
