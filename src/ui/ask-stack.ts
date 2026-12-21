// Pure rules for an Asks group shown one question at a time: step states, which question comes
// next, where the selection goes when questions are removed or reordered, and what a key means.
// No DOM and no signals here, so the rules are tested on their own (test/ask-stack.test.ts).

// The Review step's id. A question's id is a lowercase slug (checkAsks), so this one, which starts
// with a character a slug cannot, never clashes with a question.
export const REVIEW = "~review"

// A question is open, drafted on this page, or sent (the server has its answer).
export type StepState = "open" | "drafted" | "sent"

export function stepState(sent: boolean, drafted: boolean): StepState {
  if (sent) return "sent"
  return drafted ? "drafted" : "open"
}

// The next open question after `from`, wrapping round the group. Null when no other one is open.
export function nextOpen(
  ids: string[],
  stateOf: (id: string) => StepState,
  from: string,
): string | null {
  const at = ids.indexOf(from)
  for (let k = 1; k <= ids.length; k++) {
    const id = ids[(at + k + ids.length) % ids.length]
    if (id !== undefined && id !== from && stateOf(id) === "open") return id
  }
  return null
}

// Where the selection goes when the group changes. A question keeps its id, so a reorder changes
// nothing. A removed question hands the selection to the next question that is left in the old
// order, else the one before it, else Review. Review and an existing question stay as they are.
export function reselect(prev: string[], next: string[], selected: string): string {
  if (selected === REVIEW || next.includes(selected)) return selected
  const at = prev.indexOf(selected)
  if (at === -1) return next[0] ?? REVIEW
  for (let i = at + 1; i < prev.length; i++) {
    const id = prev[i]
    if (id !== undefined && next.includes(id)) return id
  }
  for (let i = at - 1; i >= 0; i--) {
    const id = prev[i]
    if (id !== undefined && next.includes(id)) return id
  }
  return REVIEW
}

// The first question to select on open: the first open one; with none open, Review.
export function openingSelection(ids: string[], stateOf: (id: string) => StepState): string {
  return ids.find((id) => stateOf(id) === "open") ?? REVIEW
}

export type KeyZone = "text" | "option" | "strip" | "card"

export type KeyIntent =
  | { type: "step"; delta: -1 | 1 }
  | { type: "pick"; index: number }
  | { type: "other" }
  | { type: "nextOpen" }
  | { type: "leave" }

type KeyInput = {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  isComposing?: boolean
}

// What a key does inside the card. `options` is the count of choices on the selected question; the
// number after the last one opens the typed answer. Typing in a field only ever leaves it (Esc) or
// goes on to the next open question (Enter); arrows and digits belong to the text.
export function askKeyIntent(e: KeyInput, zone: KeyZone, options: number): KeyIntent | null {
  if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return null
  if (zone === "text") {
    if (e.key === "Enter") return { type: "nextOpen" }
    if (e.key === "Escape") return { type: "leave" }
    return null
  }
  if (e.key === "ArrowLeft" || e.key === "k" || e.key === "K") return { type: "step", delta: -1 }
  if (e.key === "ArrowRight" || e.key === "j" || e.key === "J") return { type: "step", delta: 1 }
  if (/^[1-9]$/.test(e.key)) {
    const n = Number(e.key)
    if (n <= options) return { type: "pick", index: n - 1 }
    if (n === options + 1) return { type: "other" }
  }
  return null
}

// The words a step says for a screen reader, and the same state for the colour and mark.
export function stepLabel(p: {
  number: number
  total: number
  question: string
  state: StepState
  changed: boolean
}): string {
  const words = { open: "not answered", drafted: "drafted", sent: "sent" }[p.state]
  const changed = p.changed ? ", changed" : ""
  return `Question ${p.number} of ${p.total}: ${p.question}, ${words}${changed}`
}
