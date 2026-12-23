// Snooze and Archive: the times offered, the words, and the one Undo notice every action leaves.
import { UNTIL_REPLY, type Workstream } from "@status-hub/contract"
import type { Notices } from "./notices.ts"
import type { StoragePort } from "./ports.ts"
import type { TransportPort } from "./transport.ts"

export type ShelfAction = "snooze" | "archive" | "end" | "restore"

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")

const two = (n: number) => String(n).padStart(2, "0")
export const hhmm = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`

export const month = (d: Date) => MONTHS[d.getMonth()] ?? ""
export const weekday = (d: Date) => DAYS[d.getDay()] ?? ""

function nine(now: Date, days: number): Date {
  const d = new Date(now)
  d.setDate(d.getDate() + days)
  d.setHours(9, 0, 0, 0)
  return d
}

// "Next week" is Monday 09:00. On a Sunday that is tomorrow, so it is left out.
export function snoozeTimes(now: Date): { label: string; at: Date }[] {
  const monday = (8 - now.getDay()) % 7 || 7
  return [
    { label: "3 hours", at: new Date(now.getTime() + 3 * 3_600_000) },
    { label: "Tomorrow", at: nine(now, 1) },
    ...(monday > 1 ? [{ label: "Next week", at: nine(now, monday) }] : []),
  ]
}

// The snooze with no time: it ends when the agent replies.
export const REPLY_CHOICE = "Until the agent replies"

// When a snoozed workstream is back.
export function backWhen(snoozed: NonNullable<Workstream["snoozed"]>, now = new Date()): string {
  return snoozed.until
    ? `Back ${sayTime(new Date(snoozed.until), now)}`
    : "Back when the agent replies"
}

// "today 13:45", "tomorrow 09:00", "Mon 09:00", or with the date from a week away.
export function sayTime(at: Date, now = new Date()): string {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(at) - midnight(now)) / 86_400_000)
  const date = `${weekday(at)} ${at.getDate()} ${month(at)}`
  const day =
    days === 0
      ? "today"
      : days === 1
        ? "tomorrow"
        : days === -1
          ? "yesterday"
          : days > 1 && days < 7
            ? weekday(at)
            : date
  return `${day} ${hhmm(at)}`
}

export function backLine(back: NonNullable<Workstream["back"]>): [string, string] {
  if (back.from === "archive") return ["Back from Archived", "the agent wrote"]
  if (back.why === "reply") return ["Back from snooze", "the agent replied"]
  return back.why === "question"
    ? ["Back early", "new question"]
    : ["Back from snooze", "the time you set"]
}

// The "why it is back" line stays until the page is opened on this device.
const backKey = (id: string) => `status-hub:back:${id}`
export function backUnseen(
  w: Workstream,
  storage: StoragePort,
): NonNullable<Workstream["back"]> | null {
  return w.back && storage.get(backKey(w.id)) !== w.back.at ? w.back : null
}
export function seeBack(w: Workstream, storage: StoragePort): void {
  if (w.back) storage.set(backKey(w.id), w.back.at)
}

// Who archived it, and when or why.
export function archivedLine(a: NonNullable<Workstream["archived"]>, now = new Date()): string {
  const at = sayTime(new Date(a.at), now)
  if (a.by === "hub") return `Tidied: ${a.reason}, ${at}`
  return a.by === "user" ? `You, ${at}` : `Agent: ${a.reason}`
}

export function said(action: ShelfAction, until?: string): string {
  if (until === UNTIL_REPLY) return "Snoozed until the agent replies"
  if (action === "snooze") return `Snoozed until ${sayTime(new Date(until as string))}`
  return action === "archive" ? "Archived" : action === "end" ? "Snooze ended" : "Restored"
}

export function createShelfActions(transport: TransportPort, notices: Notices) {
  const fail = (error: unknown) => notices.notify({ text: (error as Error).message })
  const offerUndo = (id: string, text: string, reread: () => void) => {
    const run = () => void transport.shelf(id, "undo").then(reread, fail)
    notices.notify({ text, undo: true, action: { label: "Undo", run } })
  }
  return {
    offerUndo,
    // Does one action and offers its Undo. False when the hub refused it.
    async shelve(
      id: string,
      action: ShelfAction,
      until: string | undefined,
      reread: () => void,
    ): Promise<boolean> {
      try {
        await transport.shelf(id, action, until)
      } catch (error) {
        fail(error)
        return false
      }
      offerUndo(id, said(action, until), reread)
      reread()
      return true
    },
    // The user left a page. The hub archives it if it is finished and read; then offer Undo.
    async leave(id: string, reread: () => void): Promise<void> {
      if (!(await transport.leave(id))) return
      offerUndo(id, "Archived: finished", reread)
      reread()
    },
    // Without a notice here: the caller leaves the screen and offers the Undo on the next one.
    async put(id: string, action: ShelfAction, until?: string): Promise<boolean> {
      try {
        await transport.shelf(id, action, until)
        return true
      } catch (error) {
        fail(error)
        return false
      }
    },
  }
}

// What a workstream's own menu offers, as the web's ⋯ and its "put away" line do.
export function shelfChoices(w: { snoozed?: unknown; archived?: unknown }) {
  return {
    snooze: w.snoozed ? "Change snooze…" : "Snooze…",
    end: !!w.snoozed,
    archive: !w.archived,
    restore: !!w.archived,
  }
}
