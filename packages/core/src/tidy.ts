// What the hub tidies away by itself, and the settings' words for it. Pure, so every rule reads in
// one place and is tested on any clock. The hub (src/hub/tidy.ts) gathers the facts and acts.
import type { Settings } from "@threadwrangler/contract"

export type TidyRules = Pick<
  Settings,
  "tidyRead" | "tidyUnreadDays" | "tidyNudgeHours" | "tidySilentDays"
>

export const TIDY_DEFAULTS: TidyRules = {
  tidyRead: true,
  tidyUnreadDays: 7,
  tidyNudgeHours: 4,
  tidySilentDays: 1,
}
// 0 is off.
export const TIDY_UNREAD_CHOICES = [0, 3, 7, 14, 30]
export const TIDY_NUDGE_CHOICES = [0, 2, 4, 8, 24]
export const TIDY_SILENT_CHOICES = [0, 1, 2, 7]

const unit = (n: number, one: string) => (n === 0 ? "Off" : `${n} ${one}${n === 1 ? "" : "s"}`)
export const sayTidyDays = (n: number) => unit(n, "day")
export const sayTidyHours = (n: number) => unit(n, "hour")

export const FINISHED_REASON = "finished"
export const SILENT_REASON = "agent stopped responding"

// Automatic nudges in one quiet spell. A backlog that was already old when tidying began gets one.
export const AUTO_NUDGES = 2
// The least time between two automatic nudges of any threads, so a backlog never storms.
export const NUDGE_GAP_MS = 5 * 60_000
// A gone session is believed only once the agent has also been quiet this long.
const GONE_AFTER_MS = 30 * 60_000

const HOUR = 3_600_000
const DAY = 24 * HOUR

export type TidyFacts = {
  finished: boolean
  // Anything the user owes: a question, a wait, a block, a send that did not arrive.
  waitingOnUser: boolean
  // The agent's turn on an active thread.
  withAgent: boolean
  // Archived, snoozed, or brought back by the user's own hand: left alone.
  left: boolean
  // When the current quiet spell began.
  since: number
  sessionGone: boolean
  // This spell's nudges.
  nudges: { at: number; auto: boolean }[]
  // It was already old when tidying first ran.
  backlog: boolean
}

export type TidyDue = "archive-finished" | "archive-silent" | "nudge" | null

export function tidyDue(f: TidyFacts, rules: TidyRules, now: number): TidyDue {
  return tidyExplain(f, rules, now).due
}

// What is due and why, in words.
export function tidyExplain(
  f: TidyFacts,
  rules: TidyRules,
  now: number,
): { due: TidyDue; why: string } {
  const no = (why: string) => ({ due: null, why })
  const yes = (due: TidyDue, why: string) => ({ due, why })
  if (f.left) return no("archived, snoozed or brought back by the user: left alone")
  if (f.waitingOnUser) return no("it waits on the user")
  const age = now - f.since
  const quiet = `quiet for ${Math.floor(age / 60_000)} min`
  if (f.finished) {
    const days = rules.tidyUnreadDays
    return days > 0 && age >= days * DAY
      ? yes("archive-finished", `finished and ${quiet}`)
      : no(`finished, ${quiet}; archived after ${days} days (0 is never)`)
  }
  if (!f.withAgent) return no("it is not the agent's turn")
  const hours = rules.tidyNudgeHours
  const autos = f.nudges.filter((n) => n.auto).length
  const last = f.nudges.length ? Math.max(...f.nudges.map((n) => n.at)) : null
  const allowed = f.backlog ? 1 : AUTO_NUDGES
  const spent = hours === 0 || autos >= allowed
  if (rules.tidySilentDays > 0) {
    if (f.sessionGone && age >= GONE_AFTER_MS)
      return yes("archive-silent", `its session ended and ${quiet}`)
    if (spent && last !== null && now - last >= rules.tidySilentDays * DAY)
      return yes("archive-silent", "no reply to the last nudge")
  }
  if (spent)
    return no(
      hours === 0 ? "automatic nudges are off" : `${autos} of ${allowed} automatic nudges used`,
    )
  if (age < hours * HOUR) return no(`${quiet}; nudged after ${hours} h`)
  return last === null || now - last >= hours * HOUR
    ? yes("nudge", `${quiet}, ${autos} of ${allowed} automatic nudges used`)
    : no(`nudged less than ${hours} h ago`)
}
