// Snooze and Archive in this browser. The actions and words are the core's; here are the things
// only a web page does: leaving for Home with the Undo, keys and motion.
import { type ShelfAction, said } from "@threadwrangler/core"
import { goTo, leaving, movesInPlace, pageHref } from "./desk/route.ts"
import { homeHref } from "./panel.ts"
import { shelfActions } from "./platform.ts"

const CARRY = "threadwrangler:undo"
const CARRY_MS = 3000

export const shelve = shelfActions.shelve

// From a page, which closes: on the phone, Home shows the Undo notice once it has loaded.
export async function shelveAndLeave(
  id: string,
  action: "snooze" | "archive",
  until?: string,
): Promise<void> {
  if (!(await shelfActions.put(id, action, until))) return
  // Beside the list: the neighbour opens, and Undo comes back to this page.
  if (movesInPlace()) {
    shelfActions.offerUndo(id, said(action, until), () => goTo(pageHref(id)))
    return goTo(leaving(id))
  }
  try {
    const carried = { id, text: said(action, until), at: Date.now() }
    sessionStorage.setItem(CARRY, JSON.stringify(carried))
  } catch {}
  location.assign(homeHref())
}

export function showCarried(reread: () => void): void {
  try {
    const raw = sessionStorage.getItem(CARRY)
    sessionStorage.removeItem(CARRY)
    if (!raw) return
    const { id, text, at } = JSON.parse(raw) as { id: string; text: string; at: number }
    if (Date.now() - at < CARRY_MS) shelfActions.offerUndo(id, text, reread)
  } catch {}
}

export const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches

// S opens the snooze times and E archives, unless the key is being typed somewhere.
export function shelfKey(e: KeyboardEvent): "snooze" | "archive" | null {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return null
  const target = e.target as HTMLElement | null
  if (target?.closest?.("input, textarea, select, [contenteditable], [role=dialog], [role=menu]"))
    return null
  return e.key === "s" ? "snooze" : e.key === "e" ? "archive" : null
}

export type { ShelfAction }

// The page this tab shows, kept across loads: a phone browser and the panel change pages by
// loading a new document, which runs no cleanup.
const SHOWN = "threadwrangler:shown"
const showing = (id: string) => location.pathname.endsWith(`/thread/${id}`)

export function enterPage(id: string): void {
  try {
    sessionStorage.setItem(SHOWN, id)
  } catch {}
}

// The page went away. Skipped when it is only drawn again in another layout.
export function leavePage(id: string): void {
  queueMicrotask(() => {
    if (!showing(id)) leave(id)
  })
}

// After a load (or a return from the back-forward cache): leaves the page shown before. A reload
// shows the same one, so it leaves nothing.
export function leaveEarlier(): void {
  try {
    const id = sessionStorage.getItem(SHOWN)
    if (id && !showing(id)) leave(id)
  } catch {}
}

function leave(id: string): void {
  try {
    if (sessionStorage.getItem(SHOWN) === id) sessionStorage.removeItem(SHOWN)
  } catch {}
  void shelfActions.leave(id, () => {})
}
