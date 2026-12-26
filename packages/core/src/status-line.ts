// A thread's one-line status: the agent's newest words (the latest note, or the summary when it was
// written later), how old they are, and whether the thread has gone quiet since.
import type { Notification, Stale, Thread } from "@threadwrangler/contract"
import { clock } from "./clock.ts"

type Read = Pick<Thread, "state" | "summary" | "summaryAt" | "updatedAt">

export type StatusLine = {
  // Empty when the agent has said nothing yet.
  text: string
  at: string
  // The thread is stale: the words are shown greyed.
  old: boolean
  // Beside a Home card's title: "3 min", or the time of the last word once stale.
  age: string
  // Under the words on the thread page.
  said: string
}

// The time today, the weekday within a week, else the date.
export function dayWords(at: Date, now: number): { words: string; today: boolean } {
  const days = Math.floor(
    (new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000,
  )
  if (days <= 0) return { words: clock(at.toISOString()), today: true }
  const form: Intl.DateTimeFormatOptions =
    days < 7 ? { weekday: "short" } : { day: "numeric", month: "short" }
  return { words: at.toLocaleDateString("en-GB", form), today: false }
}

export function statusLine(
  thread: Read,
  note: Notification | null | undefined,
  stale: Stale | null,
  now = Date.now(),
): StatusLine {
  const summarised =
    !!thread.summary && (!note || (!!thread.summaryAt && thread.summaryAt > note.at))
  const text = summarised ? thread.summary : (note?.text ?? "")
  const at = summarised ? (thread.summaryAt ?? thread.updatedAt) : (note?.at ?? thread.updatedAt)
  const old = !!stale && thread.state !== "finished"
  const day = dayWords(new Date(at), now)
  const minutes = Math.floor((now - Date.parse(at)) / 60_000)
  const recent = minutes < 60
  const age = old || !recent ? day.words : minutes < 1 ? "now" : `${minutes} min`
  const ago = !recent ? day.words : minutes < 1 ? "just now" : `${minutes} min ago`
  const said = old
    ? `Last word ${day.today ? "at" : "on"} ${day.words}. Nothing since.`
    : `Agent, ${ago}`
  return { text, at, old, age, said }
}
