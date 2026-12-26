// The wide desktop layout's rules: the compact list, the panes beside it and where J, K and
// "send and open next" go. Pure, so the view only renders and calls them.
import type { HomeEntry } from "@threadwrangler/contract"
import { shortcutTarget } from "./attention.ts"
import { type HomeSnapshot, rowModel } from "./home-model.ts"
import { sayTime } from "./shelf.ts"

// From here the desk shows; below it the phone layout does.
export const DESK_MIN_WIDTH = 860

// One compact row. `alert` is the word at its end; bold means unread.
export function deskRow(entry: HomeEntry, now = Date.now()) {
  const card = rowModel(entry, now)
  return {
    id: entry.thread.id,
    title: entry.thread.title,
    line: card.line,
    plan: card.plan,
    sending: card.sending,
    old: card.old,
    age: card.age,
    orb: card.orb,
    unread: card.isNew || card.updated !== null,
    // One item waiting is what the list is for, so only more than one is counted.
    alert: card.blocked ? "Blocked" : entry.needsYou > 1 ? card.needs : null,
    blocked: card.blocked,
  }
}

// The list as shown, top to bottom: asked-for threads not yet opened, the open tab's, then the
// Finished ones under the You tab. Keyboard steps follow this order.
export const deskList = (home: Pick<HomeSnapshot, "fresh" | "shown" | "finished">): HomeEntry[] => [
  ...home.fresh,
  ...home.shown,
  ...home.finished,
]

// One step along the list, stopping at its ends. From outside it, the first row.
export function stepId(ids: string[], current: string | null, delta: 1 | -1): string | null {
  const at = current === null ? -1 : ids.indexOf(current)
  if (at < 0) return ids[0] ?? null
  return ids[Math.max(0, Math.min(ids.length - 1, at + delta))] ?? null
}

// Where to go once `current` leaves the list: the row under it, else the one above.
export function afterLeaving(ids: string[], current: string): string | null {
  const at = ids.indexOf(current)
  if (at < 0) return ids[0] ?? null
  return ids[at + 1] ?? ids[at - 1] ?? null
}

// "Coming back": the snoozed ones with a time first, then those waiting for a reply.
export function comingBack(home: Pick<HomeSnapshot, "snoozed">, now = new Date()) {
  return home.snoozed.map((e) => {
    const until = e.thread.snoozed?.until
    return {
      id: e.thread.id,
      title: e.thread.title,
      when: until ? sayTime(new Date(until), now) : "on a reply",
    }
  })
}

// The same session's other unfinished threads, for an open page.
export function sameSession(entries: HomeEntry[], id: string): HomeEntry[] {
  const owner = entries.find((e) => e.thread.id === id)?.thread.owner
  if (!owner) return []
  return entries.filter(
    (e) => e.thread.id !== id && e.thread.owner === owner && e.thread.state !== "finished",
  )
}

// The desk's own keys. S and E belong to Snooze and Archive, and N to the page's questions, as
// everywhere else. A field keeps every key, and so does a chord.
export type DeskKey =
  | { do: "next" | "prev" | "open" | "back" | "reply" | "start" | "undo" | "list" }
  | { do: "pick"; index: number }

const KEYS = {
  j: "next",
  k: "prev",
  Enter: "open",
  Escape: "back",
  r: "reply",
  c: "start",
  z: "undo",
  "[": "list",
} as const

export function deskKey(e: {
  key: string
  altKey?: boolean
  ctrlKey?: boolean
  metaKey?: boolean
  target: unknown
}): DeskKey | null {
  if (e.altKey || e.ctrlKey || e.metaKey || shortcutTarget(e.target)) return null
  if (/^[1-9]$/.test(e.key)) return { do: "pick", index: Number(e.key) - 1 }
  const action = KEYS[e.key as keyof typeof KEYS]
  return action ? { do: action } : null
}
