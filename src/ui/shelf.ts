// Snooze and Archive in this browser. The actions and words are the core's; here are the things
// only a web page does: leaving for Home with the Undo, keys and motion.
import { type ShelfAction, said } from "@status-hub/core"
import { goTo, leaving, movesInPlace, pageHref } from "./desk/route.ts"
import { homeHref } from "./panel.ts"
import { shelfActions } from "./platform.ts"

const CARRY = "status-hub:undo"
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

// The page went away. Skipped when it is only drawn again in another layout.
export function leavePage(id: string): void {
  queueMicrotask(() => {
    if (location.pathname !== `/w/${id}`) void shelfActions.leave(id, () => {})
  })
}
