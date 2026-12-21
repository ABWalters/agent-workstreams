// Client-side drafts for one workstream. Nothing is sent until the composer's one Send: Ask choices,
// ticks, comments and the reply are held here and in localStorage, so a reload or a live re-render
// keeps them. One registry hands every component the same instance for a workstream.
import { createSignal } from "solid-js"
import { answerKey, type BatchItem, type BlockView, fingerprintOf } from "../shared/types.ts"

// `images` are asset names of pictures uploaded with the draft (see attachments.ts).
export type AnswerDraft = { choice: string[]; text: string; images?: string[] }
// `at` is when the draft was written: a block changed after it is flagged on the page.
export type CommentDraft = {
  id: string
  block: string
  quote?: string
  anchor?: string
  text: string
  images?: string[]
  at: string
}
// `editing` is the pending comment this box rewrites, when it was opened with Edit.
export type Compose = {
  block: string
  quote?: string
  anchor?: string
  text: string
  images?: string[]
  editing?: string
}
export type Stored = {
  answers: Record<string, AnswerDraft>
  done: string[]
  // Plan steps left out, as "block/step" keys.
  left: string[]
  comments: CommentDraft[]
  compose: Compose | null
  reply: string
  replyImages: string[]
  // The fingerprint of the Ask (or ActionRequired) each answer and tick was made on, by answerKey.
  // The batch sends it, so the hub applies the answer only to the version the user saw.
  seen: Record<string, string>
}

const EMPTY: Stored = {
  answers: {},
  done: [],
  left: [],
  comments: [],
  compose: null,
  reply: "",
  replyImages: [],
  seen: {},
}

export type Counts = {
  answers: number
  done: number
  left: number
  comments: number
  reply: boolean
}

export type Drafts = ReturnType<typeof createDrafts>

export function createDrafts(workstream: string, storage: Storage | null = defaultStorage()) {
  const key = `status-hub:drafts:${workstream}`
  const [state, setState] = createSignal<Stored>(load())

  function load(): Stored {
    try {
      const raw = storage?.getItem(key)
      return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Stored>) } : EMPTY
    } catch {
      return EMPTY
    }
  }

  function commit(next: Stored) {
    setState(next)
    try {
      if (next === EMPTY || isEmpty(next)) storage?.removeItem(key)
      else storage?.setItem(key, JSON.stringify(next))
    } catch {
      // Storage full or disabled: the drafts still live in memory for this page.
    }
  }

  return {
    workstream,
    state,
    answerFor: (block: string, question?: string) => state().answers[answerKey(block, question)],
    isDone: (block: string) => state().done.includes(block),
    isLeft: (block: string, step: string) => state().left.includes(`${block}/${step}`),
    commentsFor: (block: string) => state().comments.filter((c) => c.block === block),

    // Choose an option. A single-choice Ask keeps only the newest pick; a multi one toggles. An option
    // replaces the typed answer, so the two never mix.
    // `fp` is the version of the Ask the user is looking at; it is recorded with the draft.
    pick(block: string, id: string, multi: boolean, question?: string, fp?: string) {
      const cur = state().answers[answerKey(block, question)] ?? { choice: [], text: "" }
      const choice = !multi
        ? [id]
        : cur.choice.includes(id)
          ? cur.choice.filter((c) => c !== id)
          : [...cur.choice, id]
      this.putAnswer(block, { choice, text: "" }, question, fp)
    },
    // Selects the typed answer: no option stays chosen. The typed text itself is kept.
    chooseOther(block: string, question?: string, fp?: string) {
      const cur = state().answers[answerKey(block, question)] ?? { choice: [], text: "" }
      this.putAnswer(block, { ...cur, choice: [] }, question, fp)
    },
    setAnswerText(block: string, text: string, question?: string, fp?: string) {
      const cur = state().answers[answerKey(block, question)] ?? { choice: [], text: "" }
      this.putAnswer(block, { ...cur, text }, question, fp)
    },
    setAnswerImages(block: string, images: string[], question?: string, fp?: string) {
      const cur = state().answers[answerKey(block, question)] ?? { choice: [], text: "" }
      this.putAnswer(block, { ...cur, images }, question, fp)
    },
    putAnswer(block: string, draft: AnswerDraft, question?: string, fp?: string) {
      const key = answerKey(block, question)
      const answers = { ...state().answers }
      const seen = { ...state().seen }
      if (draft.choice.length === 0 && draft.text.trim() === "" && !draft.images?.length) {
        delete answers[key]
        delete seen[key]
      } else {
        answers[key] = draft
        if (fp) seen[key] = fp
      }
      commit({ ...state(), answers, seen })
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
    startCompose(block: string, quote?: string, anchor?: string) {
      commit({ ...state(), compose: { block, quote, anchor, text: "" } })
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
      const comment: CommentDraft = {
        id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        block: compose.block,
        quote: compose.quote,
        anchor: compose.anchor,
        text: compose.text.trim(),
        ...(compose.images?.length ? { images: compose.images } : {}),
        at: new Date().toISOString(),
      }
      commit({ ...state(), compose: null, comments: [...state().comments, comment] })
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

    counts(): Counts {
      const s = state()
      return {
        answers: Object.values(s.answers).filter(
          (a) => a.choice.length > 0 || a.text.trim() || a.images?.length,
        ).length,
        done: s.done.length,
        left: s.left.length,
        comments: s.comments.length,
        reply: s.reply.trim() !== "" || s.replyImages.length > 0,
      }
    },

    // The batch: answers, ticks, comments, then the reply. Order is the order the server reads.
    items(): BatchItem[] {
      const s = state()
      const out: BatchItem[] = []
      for (const [key, a] of Object.entries(s.answers)) {
        if (a.choice.length === 0 && a.text.trim() === "" && !a.images?.length) continue
        // A block id has no "/", so a key with one names a question of an Asks group.
        const [block, question] = key.split("/")
        const item: BatchItem = { kind: "answer", block: block ?? key, choice: a.choice }
        if (question) item.question = question
        if (a.text.trim()) item.text = a.text.trim()
        if (a.images?.length) item.images = a.images
        const fingerprint = s.seen[key]
        if (fingerprint) item.fingerprint = fingerprint
        out.push(item)
      }
      for (const block of s.done) {
        const fingerprint = s.seen[block]
        out.push(fingerprint ? { kind: "done", block, fingerprint } : { kind: "done", block })
      }
      for (const key of s.left) {
        const [block, step] = key.split("/")
        if (block && step) out.push({ kind: "leave", block, step })
      }
      for (const c of s.comments) {
        out.push({
          kind: "comment",
          block: c.block,
          ...(c.quote ? { quote: c.quote } : {}),
          ...(c.anchor ? { anchor: c.anchor } : {}),
          ...(c.text ? { text: c.text } : {}),
          ...(c.images?.length ? { images: c.images } : {}),
        })
      }
      if (s.reply.trim() || s.replyImages.length > 0) {
        out.push({
          kind: "reply",
          ...(s.reply.trim() ? { text: s.reply.trim() } : {}),
          ...(s.replyImages.length > 0 ? { images: s.replyImages } : {}),
        })
      }
      return out
    },

    // What is held right now, so a failed send can be restored exactly.
    snapshot(): Stored {
      return structuredClone(state())
    },
    // Undo: put back what was sent. The compose box the user is typing in stays as it is.
    restore(saved: Stored) {
      commit({ ...saved, compose: state().compose })
    },
    // After a sent batch: the held drafts leave; the open comment box stays.
    clearSent() {
      commit({ ...EMPTY, compose: state().compose })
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
      const left = s.left.filter((key) => kept(key.split("/")[0] ?? key))
      const comments = s.comments.filter((c) => kept(c.block))
      const compose = s.compose && kept(s.compose.block) ? s.compose : null
      const dropped =
        Object.keys(s.answers).length -
        Object.keys(answers).length +
        (s.done.length - done.length) +
        (s.left.length - left.length) +
        (s.comments.length - comments.length) +
        (s.compose && !compose ? 1 : 0)
      if (dropped === 0) return 0
      commit({
        ...s,
        answers,
        done,
        left,
        comments,
        compose,
        seen: keepSeen(s.seen, answers, done),
      })
      setNotice(workstream, dropped)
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
      const left = s.left.filter((key) => {
        const [block, step] = key.split("/")
        const view = byId.get(block ?? "")
        return !view || (view.steps ?? []).some((line) => line.id === step)
      })
      const dropped =
        Object.keys(s.answers).length -
        Object.keys(answers).length +
        (s.done.length - done.length) +
        (s.left.length - left.length)
      const seen = keepSeen({ ...s.seen, ...adopted }, answers, done)
      if (dropped === 0) {
        if (Object.keys(adopted).length > 0) commit({ ...s, seen })
        return 0
      }
      commit({ ...s, answers, done, left, seen })
      setNotice(workstream, dropped)
      return dropped
    },
  }
}

// The recorded versions of the drafts that are still held.
function keepSeen(
  seen: Record<string, string>,
  answers: Record<string, AnswerDraft>,
  done: string[],
): Record<string, string> {
  const held = new Set([...Object.keys(answers), ...done])
  return Object.fromEntries(Object.entries(seen).filter(([key]) => held.has(key)))
}

// The one-time notice that drafts were dropped with their removed blocks, per workstream.
const [notices, setNotices] = createSignal<Record<string, number>>({})
function setNotice(workstream: string, count: number) {
  setNotices({ ...notices(), [workstream]: count })
}

export function dropNotice(workstream: string): number {
  return notices()[workstream] ?? 0
}

export function dismissDropNotice(workstream: string) {
  setNotice(workstream, 0)
}

export function dropNoticeText(count: number): string {
  return count === 1
    ? "1 draft was removed: its block or question changed or was removed."
    : `${count} drafts were removed: their blocks or questions changed or were removed.`
}

function isEmpty(s: Stored): boolean {
  return (
    Object.keys(s.answers).length === 0 &&
    s.done.length === 0 &&
    s.left.length === 0 &&
    s.comments.length === 0 &&
    s.compose === null &&
    s.reply === "" &&
    s.replyImages.length === 0
  )
}

function defaultStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage
}

// One instance per workstream for the life of the page.
const registry = new Map<string, Drafts>()

export function draftsFor(workstream: string): Drafts {
  let drafts = registry.get(workstream)
  if (!drafts) {
    drafts = createDrafts(workstream)
    registry.set(workstream, drafts)
  }
  return drafts
}

// Test seam: forget the in-memory instances, as a reload would.
export function forgetDrafts() {
  registry.clear()
}

// How many things the one Send would post: the count the composer and the Review step both show.
export function sendableCount(c: Counts): number {
  return c.answers + c.done + c.left + c.comments + (c.reply ? 1 : 0)
}

// "Send 3 answers + 2 comments": the one Send says what it sends.
export function sendLabel(c: Counts): string {
  const parts: string[] = []
  if (c.answers) parts.push(`${c.answers} ${c.answers === 1 ? "answer" : "answers"}`)
  if (c.done) parts.push(`${c.done} done`)
  if (c.left) parts.push(`${c.left} left out`)
  if (c.comments) parts.push(`${c.comments} ${c.comments === 1 ? "comment" : "comments"}`)
  if (c.reply) parts.push(parts.length ? "reply" : "reply")
  return parts.length ? `Send ${parts.join(" + ")}` : "Send"
}
