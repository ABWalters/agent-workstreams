// One side's unsent drafts for one thread, saved as they are made. The web page holds both
// halves; the app holds the reply and leaves the rest to the page.
import { answerKey, type BlockView, fingerprintOf } from "@threadwrangler/contract"
import {
  EMPTY_DRAFTS,
  keepSeen,
  type Part,
  pagePart,
  replyPart,
  withoutSent,
  withRestored,
  written,
} from "./draft-batch.ts"
import type { AnswerDraft, CommentDraft, Compose, MessageDraft, Stored } from "./draft-shapes.ts"
import type { StoragePort } from "./ports.ts"
import { createStore } from "./store.ts"

export const draftsKey = (thread: string) => `threadwrangler:drafts:${thread}`

function pendingComment(from: Compose, text: string): CommentDraft {
  return {
    id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    block: from.block,
    quote: from.quote,
    anchor: from.anchor,
    ...(from.replyTo ? { replyTo: from.replyTo } : {}),
    text,
    ...(from.images?.length ? { images: from.images } : {}),
    at: new Date().toISOString(),
  }
}

export function createDraftStore(thread: string, storage: StoragePort) {
  const key = draftsKey(thread)
  const store = createStore<Stored>(load())
  const state = () => store.getSnapshot()

  function load(): Stored {
    try {
      const raw = storage.get(key)
      return raw ? { ...EMPTY_DRAFTS, ...(JSON.parse(raw) as Partial<Stored>) } : EMPTY_DRAFTS
    } catch {
      return EMPTY_DRAFTS
    }
  }

  function commit(next: Stored) {
    store.set(next)
    try {
      // An empty value means nothing is kept.
      storage.set(key, isEmpty(next) ? "" : JSON.stringify(next))
    } catch {
      // Storage full or disabled: the drafts still live in memory.
    }
  }

  // The draft an edit builds on. A skip holds nothing to build on, so any edit replaces it.
  function editable(block: string, question?: string): AnswerDraft {
    const cur = state().answers[answerKey(block, question)]
    return cur && !cur.skipped ? cur : { choice: [], text: "" }
  }

  return {
    thread,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,

    // Choose an option. A single-choice Ask keeps only the newest pick; a multi one toggles. An option
    // replaces the typed answer, so the two never mix.
    // `fp` is the version of the Ask the user is looking at; it is recorded with the draft.
    pick(block: string, id: string, multi: boolean, question?: string, fp?: string) {
      const cur = editable(block, question)
      const choice = !multi
        ? [id]
        : cur.choice.includes(id)
          ? cur.choice.filter((c) => c !== id)
          : [...cur.choice, id]
      this.putAnswer(block, { choice, text: "" }, question, fp)
    },
    // Selects the typed answer: no option stays chosen. The typed text itself is kept.
    chooseOther(block: string, question?: string, fp?: string) {
      const cur = editable(block, question)
      this.putAnswer(block, { ...cur, choice: [] }, question, fp)
    },
    setAnswerText(block: string, text: string, question?: string, fp?: string) {
      const cur = editable(block, question)
      this.putAnswer(block, { ...cur, text }, question, fp)
    },
    setAnswerImages(block: string, images: string[], question?: string, fp?: string) {
      const cur = editable(block, question)
      this.putAnswer(block, { ...cur, images }, question, fp)
    },
    putAnswer(block: string, draft: AnswerDraft, question?: string, fp?: string) {
      const key = answerKey(block, question)
      const answers = { ...state().answers }
      const seen = { ...state().seen }
      if (!written(draft)) {
        delete answers[key]
        delete seen[key]
      } else {
        answers[key] = draft
        if (fp) seen[key] = fp
      }
      commit({ ...state(), answers, seen })
    },

    // Sets or clears what is drafted on a message; `fp` is the version on screen.
    setMessage(block: string, draft: MessageDraft | null, fp?: string) {
      const messages = { ...state().messages }
      const seen = { ...state().seen }
      if (!draft || (!draft.decision && !draft.edit && !draft.opened)) {
        delete messages[block]
        delete seen[block]
      } else {
        messages[block] = draft
        if (fp) seen[block] = fp
      }
      commit({ ...state(), messages, seen })
    },

    // Skips a question, or takes the skip back. A skip replaces whatever was drafted.
    toggleSkip(block: string, question?: string, fp?: string) {
      const skipped = !state().answers[answerKey(block, question)]?.skipped
      this.putAnswer(block, { choice: [], text: "", skipped }, question, fp)
    },

    // Leaving a plan step out is a draft; leaving it in again drops the draft.
    toggleLeave(block: string, step: string) {
      const key = `${block}/${step}`
      const left = state().left.filter((k) => k !== key)
      commit({ ...state(), left: left.length === state().left.length ? [...left, key] : left })
    },

    setDone(block: string, on: boolean, fp?: string) {
      const done = state().done.filter((b) => b !== block)
      const seen = { ...state().seen }
      if (!on) delete seen[block]
      else if (fp) seen[block] = fp
      commit({ ...state(), done: on ? [...done, block] : done, seen })
    },

    // The comment box under a block. Add comment moves the text into the pending list.
    startCompose(block: string, quote?: string, anchor?: string, replyTo?: string) {
      commit({ ...state(), compose: { block, quote, anchor, replyTo, text: "" } })
    },
    // Opens the box on a pending comment, to rewrite it (the phone's Edit).
    startEdit(id: string) {
      const c = state().comments.find((x) => x.id === id)
      if (c)
        commit({
          ...state(),
          compose: {
            block: c.block,
            quote: c.quote,
            anchor: c.anchor,
            replyTo: c.replyTo,
            text: c.text,
            images: c.images,
            editing: id,
          },
        })
    },
    setComposeText(text: string) {
      const compose = state().compose
      if (compose) commit({ ...state(), compose: { ...compose, text } })
    },
    setComposeImages(images: string[]) {
      const compose = state().compose
      if (compose) commit({ ...state(), compose: { ...compose, images } })
    },
    cancelCompose() {
      commit({ ...state(), compose: null })
    },
    addComment() {
      const compose = state().compose
      if (!compose || (compose.text.trim() === "" && !compose.images?.length)) return
      if (compose.editing) {
        const text = compose.text.trim()
        const images = compose.images
        const comments = state().comments.map((c) =>
          c.id === compose.editing ? { ...c, text, images } : c,
        )
        commit({ ...state(), compose: null, comments })
        return
      }
      const comment = pendingComment(compose, compose.text.trim())
      commit({ ...state(), compose: null, comments: [...state().comments, comment] })
    },
    // A comment whose words came after its box closed: a new one, or the one it rewrites.
    addSpoken(from: Compose, text: string) {
      const comments = state().comments
      const images = from.images?.length ? { images: from.images } : {}
      if (from.editing && comments.some((c) => c.id === from.editing)) {
        const next = comments.map((c) => (c.id === from.editing ? { ...c, text, ...images } : c))
        commit({ ...state(), comments: next })
      } else commit({ ...state(), comments: [...comments, pendingComment(from, text)] })
    },
    editComment(id: string, text: string) {
      const comments = state().comments.map((c) => (c.id === id ? { ...c, text } : c))
      commit({ ...state(), comments })
    },
    removeComment(id: string) {
      commit({ ...state(), comments: state().comments.filter((c) => c.id !== id) })
    },

    setReply(text: string) {
      commit({ ...state(), reply: text })
    },
    setReplyImages(images: string[]) {
      commit({ ...state(), replyImages: images })
    },

    // Both halves, as the sender takes them.
    take: (): Part => ({ ...pagePart(state()), ...replyPart(state()) }),
    // After a send: what is still as it was sent leaves.
    removeSent(sent: Part) {
      commit(withoutSent(state(), sent))
    },
    // Undo, or a send that was refused.
    restore(sent: Part) {
      commit(withRestored(state(), sent))
    },

    // Drops the drafts on blocks that are no longer on the page (live is their ids). Returns how many
    // were dropped; a non-zero count is announced once through dropNotice.
    dropOrphans(live: string[]): number {
      const alive = new Set(live)
      const s = state()
      const kept = (block: string) => alive.has(block)
      const answers = Object.fromEntries(
        Object.entries(s.answers).filter(([key]) => kept(key.split("/")[0] ?? key)),
      )
      const done = s.done.filter(kept)
      const messages = Object.fromEntries(Object.entries(s.messages).filter(([k]) => kept(k)))
      const left = s.left.filter((key) => kept(key.split("/")[0] ?? key))
      const comments = s.comments.filter((c) => kept(c.block))
      const compose = s.compose && kept(s.compose.block) ? s.compose : null
      const dropped =
        Object.keys(s.answers).length -
        Object.keys(answers).length +
        (s.done.length - done.length) +
        (Object.keys(s.messages).length - Object.keys(messages).length) +
        (s.left.length - left.length) +
        (s.comments.length - comments.length) +
        (s.compose && !compose ? 1 : 0)
      if (dropped === 0) return 0
      commit({
        ...s,
        answers,
        messages,
        done,
        left,
        comments,
        compose,
        seen: keepSeen(s.seen, answers, done, messages),
      })
      return dropped
    },

    // Drops the drafts made on a version of an Ask that has since changed, or on a plan step that
    // is gone, so one stale draft cannot make the whole batch fail. A draft with no recorded version
    // was made by an older viewer: it takes the version on screen now, so nothing the user typed is
    // lost. Returns how many were dropped; announced once.
    dropStale(blocks: BlockView[]): number {
      const s = state()
      const byId = new Map(blocks.map((b) => [b.id, b]))
      const adopted: Record<string, string> = {}
      const stale = (key: string) => {
        const [block, question] = key.split("/")
        const view = byId.get(block ?? key)
        if (!view) return false // a removed block: dropOrphans owns it
        if (s.seen[key] === undefined) {
          const version = fingerprintOf(view, question)
          if (version !== undefined) adopted[key] = version
          return false
        }
        return fingerprintOf(view, question) !== s.seen[key]
      }
      const answers = Object.fromEntries(Object.entries(s.answers).filter(([k]) => !stale(k)))
      const done = s.done.filter((b) => !stale(b))
      const messages = Object.fromEntries(Object.entries(s.messages).filter(([k]) => !stale(k)))
      const left = s.left.filter((key) => {
        const [block, step] = key.split("/")
        const view = byId.get(block ?? "")
        return !view || (view.steps ?? []).some((line) => line.id === step)
      })
      const dropped =
        Object.keys(s.answers).length -
        Object.keys(answers).length +
        (s.done.length - done.length) +
        (Object.keys(s.messages).length - Object.keys(messages).length) +
        (s.left.length - left.length)
      const seen = keepSeen({ ...s.seen, ...adopted }, answers, done, messages)
      if (dropped === 0) {
        if (Object.keys(adopted).length > 0) commit({ ...s, seen })
        return 0
      }
      commit({ ...s, answers, messages, done, left, seen })
      return dropped
    },
  }
}

// The words of the one-time notice for what dropOrphans and dropStale took.
export function dropNoticeText(count: number): string {
  return count === 1
    ? "1 draft was removed: its block or question changed or was removed."
    : `${count} drafts were removed: their blocks or questions changed or were removed.`
}

export type DraftStore = ReturnType<typeof createDraftStore>

function isEmpty(s: Stored): boolean {
  return (
    Object.keys(s.answers).length === 0 &&
    s.done.length === 0 &&
    Object.keys(s.messages).length === 0 &&
    s.left.length === 0 &&
    s.comments.length === 0 &&
    s.compose === null &&
    s.reply === "" &&
    s.replyImages.length === 0
  )
}
