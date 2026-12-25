// What a thread page says about itself above its title: the status and session in the top bar, and
// the lines at the head of its ⋯ menu. One rule for the web page, the iPhone and the iPad.
import {
  displayStatus,
  idleWords,
  type PageResponse,
  type SentSend,
  sentPhase,
  UNTIL_REPLY,
} from "@threadwrangler/contract"
import { clock } from "./clock.ts"
import { finishedAt } from "./finished.ts"
import { idleMinutes } from "./nudge.ts"
import { sessionLabel } from "./session-picker.ts"
import { month, said, sayTime, weekday } from "./shelf.ts"

export type HeadTone = "needs" | "agent" | "finished" | "snoozed" | "quiet"

export type PageHead = {
  tone: HeadTone
  status: string
  // When the turn passed, for a bar with room for it.
  time: string | null
  // The owning session, and its project for a bar with room. `sessionState` says it has ended or
  // is unknown.
  session: string
  project: string
  sessionState: string
  // The ⋯ menu: who the page belongs to, since when, what it is about, and what it used to say.
  owner: string
  since: string
  summary: string | null
  earlier: { id: string; blocks: number } | null
}

// "13:45" today, "Mon" within a week, else "3 Jan": short enough for a phone's bar.
function backShort(until: string, now: Date): string {
  if (until === UNTIL_REPLY) return ""
  const at = new Date(until)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(at) - midnight(now)) / 86_400_000)
  if (days <= 0) return clock(until)
  return days < 7 ? weekday(at) : `${at.getDate()} ${month(at)}`
}

type Read = Pick<
  PageResponse,
  "thread" | "turn" | "session" | "stale" | "stopped" | "archives" | "events"
>

export function pageHead(
  view: Read,
  // What is on its way from this client, with the hub's own record of sends.
  sends: SentSend[],
  now = new Date(),
): PageHead {
  const { thread, session, stale } = view
  const phase = sentPhase(sends)
  // A send on its way has handed the turn over, before the hub says so.
  const handed =
    (phase === "hold" || phase === "waiting") &&
    view.turn.turn === "you" &&
    !sends.some((s) => s.unsent)
  const turn = handed ? { turn: "agent" as const, since: sends.at(-1)?.at ?? null } : view.turn
  const display = displayStatus(thread.state, turn)
  const label = sessionLabel(session)
  const tail = label.state ? ` · ${label.state}` : ""
  const base = {
    session: session?.title || label.name,
    project: session?.title ? (session.project ?? "") : "",
    sessionState: label.state,
    owner: `${label.name}${tail}`,
    summary: thread.state === "finished" ? null : thread.summary || null,
    earlier: view.archives.at(-1) ?? null,
  }
  if (thread.state === "finished") {
    const at = finishedAt(thread, view.events)
    const since = `Finished ${sayTime(new Date(at), now)}`
    return { ...base, tone: "finished", status: "Finished", time: null, since }
  }
  if (thread.archived) {
    return { ...base, tone: "quiet", status: "Archived", time: null, since: "Archived" }
  }
  if (thread.snoozed) {
    const until = thread.snoozed.until ?? UNTIL_REPLY
    const short = backShort(until, now)
    return {
      ...base,
      tone: "snoozed",
      status: short ? `Snoozed · ${short}` : "Snoozed",
      time: null,
      since: said("snooze", until),
    }
  }
  const time = display.since ? clock(display.since) : null
  const idle =
    display.kind === "agent" && stale && !view.stopped
      ? `, idle ${idleWords(idleMinutes(stale, now.getTime()))}`
      : ""
  return {
    ...base,
    tone: display.kind === "needs" ? "needs" : display.kind === "agent" ? "agent" : "quiet",
    status: display.label,
    time,
    since: time ? `${display.label} since ${time}${idle}` : display.label,
  }
}
