// The selected step of an Asks group, as a signal. The selection is kept by question id, never by
// index, so a question that changes on screen stays put. It also remembers each question's wording
// and version, so a changed question gets a mark, and it saves the place in sessionStorage so a
// live re-render or a reload keeps it.

import {
  nextOpen,
  openingSelection,
  reselect,
  type StepState,
  stepState,
} from "@threadwrangler/core"
import { createEffect, createMemo, createSignal, untrack } from "solid-js"

// A changed question: its wording before the change, and whether the user had a pick on it then.
export type Changed = { was: string; hadDraft: boolean }
type Seen = { question: string; fp?: string; drafted: boolean }
type Saved = { selected: string; seen: Record<string, Seen>; changed: Record<string, Changed> }

export type Question = { id: string; question: string }
export type SelectionInput = {
  blockId: string
  questions: () => Question[]
  fingerprint: (id: string) => string | undefined
  drafted: (id: string) => boolean
  sent: (id: string) => boolean
}

// The DOM event an edge-tab jump sends to a question: `{ block, question }`. The group selects it.
export const ASK_SELECT = "threadwrangler:ask-select"

const storageKey = (block: string) => `threadwrangler:asks:${block}`

function load(block: string): Partial<Saved> {
  try {
    const raw =
      typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(storageKey(block))
    return raw ? (JSON.parse(raw) as Partial<Saved>) : {}
  } catch {
    return {}
  }
}

function save(block: string, saved: Saved) {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(storageKey(block), JSON.stringify(saved))
    }
  } catch {
    // Storage full or disabled: the place is kept in memory for this view only.
  }
}

export function createAskSelection(input: SelectionInput) {
  const saved = load(input.blockId)
  const ids = () => input.questions().map((q) => q.id)
  const stateOf = (id: string): StepState => stepState(input.sent(id), input.drafted(id))

  const remembered = saved.selected ?? ""
  const [selected, setSelected] = createSignal<string>(
    ids().includes(remembered) ? remembered : openingSelection(ids(), stateOf),
  )
  // Which way the last move went: the panel slides in from that side.
  const [dir, setDir] = createSignal<"fwd" | "back">("fwd")
  const [moved, setMoved] = createSignal(false)
  const [changed, setChanged] = createSignal<Record<string, Changed>>(saved.changed ?? {})
  const [announce, setAnnounce] = createSignal("")
  let seen: Record<string, Seen> = saved.seen ?? {}

  // A question whose version changed while it is on the page gets a mark. The mark stays until the
  // user has been on that question and moved off it.
  createEffect(() => {
    const marks: Record<string, Changed> = {}
    const before = untrack(changed)
    const next: Record<string, Seen> = {}
    for (const q of input.questions()) {
      const fp = input.fingerprint(q.id)
      const drafted = input.drafted(q.id)
      const previous = seen[q.id]
      if (previous && previous.fp !== fp) {
        marks[q.id] = { was: previous.question, hadDraft: previous.drafted }
      } else if (before[q.id]) {
        marks[q.id] = before[q.id]
      }
      next[q.id] = { question: q.question, fp, drafted }
    }
    seen = next
    setChanged(marks)
  })

  // When a question is removed or reordered, the selection follows its id (see reselect).
  // The previous list is kept here, not read from `on`: `on` with defer has no previous input until its
  // second run, so it cannot be relied on for the first change.
  const key = createMemo(() => ids().join("\n"))
  let lastKey = untrack(key)
  createEffect(() => {
    const cur = key()
    if (cur === lastKey) return
    const prev = lastKey
    lastKey = cur
    const current = untrack(selected)
    const nextSel = reselect(prev ? prev.split("\n") : [], cur ? cur.split("\n") : [], current)
    if (nextSel !== current) setSelected(nextSel)
  })

  // A question the user sent moves the selection on to the next open one. Only a send does this:
  // a pick never moves it.
  const wasSent: Record<string, boolean> = {}
  createEffect(() => {
    for (const id of ids()) {
      const now = input.sent(id)
      if (now && wasSent[id] === false && untrack(selected) === id) {
        go(nextOpen(ids(), stateOf, id) ?? id)
      }
      wasSent[id] = now
    }
  })

  createEffect(() => save(input.blockId, { selected: selected(), seen, changed: changed() }))

  function label(id: string): string {
    const at = ids().indexOf(id)
    const q = input.questions()[at]
    return q ? `Question ${at + 1} of ${ids().length}: ${q.question}` : ""
  }

  // Moves the selection. A move that stays put does nothing. Returns whether it moved.
  function go(to: string): boolean {
    const cur = untrack(selected)
    if (to === cur || !ids().includes(to)) return false
    const list = ids()
    setDir(list.indexOf(to) > list.indexOf(cur) ? "fwd" : "back")
    setMoved(true)
    const marks = untrack(changed)
    if (marks[cur]) {
      const rest = { ...marks }
      delete rest[cur]
      setChanged(rest)
    }
    setSelected(to)
    setAnnounce(label(to))
    return true
  }

  return {
    selected,
    dir,
    moved,
    changed,
    announce,
    ids,
    stateOf,
    go,
    select: go,
    step(delta: -1 | 1) {
      const list = ids()
      const at = list.indexOf(untrack(selected))
      const to = list[at + delta]
      return to === undefined ? false : go(to)
    },
    nextOpenFrom(id: string): string | null {
      return nextOpen(ids(), stateOf, id)
    },
  }
}
