// The reminder a tool reply carries: pages of the calling session that hold answers it has not
// followed up with a write. Capped hard, so it costs few tokens, and each page is named once.
import type { Batch } from "@threadwrangler/contract"
import { idleWords } from "@threadwrangler/contract"
import { guide } from "@threadwrangler/guidance"

// An answered page is left alone this long before it counts as forgotten.
export const UNUPDATED_MINUTES = 10
export const REMINDER_LINES = 3
export const REMINDER_CHARS = 400

export type Unupdated = { id: string; since: string }

// Since when an answered page has waited for the agent, or null. `batches` are the page's.
export function unupdatedSince(batches: Batch[], now: number): string | null {
  const since = batches
    .filter((b) => !b.nudge && b.state === "sent" && !b.ackedAt)
    .map((b) => b.pickedAt ?? b.sentAt ?? b.at)
    .sort()[0]
  if (since === undefined || now - Date.parse(since) < UNUPDATED_MINUTES * 60_000) return null
  return since
}

// At most REMINDER_LINES pages, longest waiting first, within REMINDER_CHARS characters.
export function reminderText(pages: Unupdated[], now: number): string {
  if (pages.length === 0) return ""
  const upkeep = guide("hints/upkeep")
  const head = upkeep.section("Head")
  const oldest = [...pages].sort((a, b) => a.since.localeCompare(b.since))
  const lines = oldest.slice(0, REMINDER_LINES).map((p) => {
    const age = idleWords(Math.floor((now - Date.parse(p.since)) / 60_000))
    return upkeep.section("Line", { id: p.id, age })
  })
  for (;;) {
    const more = pages.length - lines.length
    const text = [
      head,
      ...lines,
      ...(more > 0 ? [upkeep.section("More", { count: more })] : []),
    ].join("\n")
    if (text.length <= REMINDER_CHARS || lines.length === 0) return text
    lines.pop()
  }
}

// What each session has been told. A reminder is sent only when it has something new to say.
export class Reminders {
  private readonly told = new Map<string, Set<string>>()

  next(session: string, pages: Unupdated[], now: number): string {
    const seen = this.told.get(session)
    const keys = pages.map((p) => `${p.id}@${p.since}`)
    if (keys.every((k) => seen?.has(k))) return ""
    this.told.set(session, new Set(keys))
    return reminderText(pages, now)
  }
}
