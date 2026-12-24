// How the quiet rules are put into words, the same in the app and the web.
import type { QuietRules, QuietWindow, Settings } from "@threadwrangler/contract"
import { quietState, wallAt } from "./quiet.ts"

export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
export const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]

export const sayMinutes = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

export function sayDays(days: number[]): string {
  const sorted = [...days].sort()
  const key = sorted.join("")
  if (key === "0123456") return "Every day"
  if (key === "01234") return "Monday to Friday"
  if (key === "56") return "Saturday and Sunday"
  if (sorted.length === 0) return "No days"
  if (sorted.length === 1) return DAY_NAMES[sorted[0] as number] as string
  return sorted.map((d) => DAY_SHORT[d]).join(", ")
}

export const sayWindow = (w: QuietWindow) => `${sayMinutes(w.from)} to ${sayMinutes(w.to)}`

// "07:00", "tomorrow 07:00" or "Mon 07:00", in the rules' zone.
export function sayWhen(rules: QuietRules, at: number, now: number): string {
  const then = wallAt(rules.zone, at)
  const today = wallAt(rules.zone, now)
  const time = sayMinutes(then.minutes)
  const days = (then.day - today.day + 7) % 7
  if (at - now <= 12 * 3_600_000 || (days === 0 && at - now < 86_400_000)) return time
  return `${days === 1 ? "tomorrow" : DAY_SHORT[then.day]} ${time}`
}

export const zoneName = (zone: string) => zone.split("/").pop()?.replaceAll("_", " ") ?? zone

export type QuietAction = "pause" | "resume" | "change" | "skip" | "unskip"

export type Headline = {
  title: string
  sub: string
  note: string
  actions: { id: QuietAction; label: string; primary?: boolean }[]
}

const line = (
  title: string,
  sub: string,
  actions: Headline["actions"] = [],
  note = "",
): Headline => ({ title, sub, note, actions })

// What the rules do right now, and the one action for it.
export function quietHeadline(settings: Settings, now: number, held = 0): Headline {
  if (!settings.notify.needs && !settings.notify.finished) {
    return line("Nothing notifies you.", "Choose an event below.")
  }
  const state = quietState(settings, now)
  const say = (at: number) => sayWhen(settings, at, now)
  const pause = { id: "pause", label: "Pause…" } as const
  if (state.paused && settings.pauseUntil) {
    const end = Date.parse(settings.pauseUntil)
    // A pause that ends inside quiet hours leaves it quiet until they end.
    const later = state.until === null || state.until > end
    return line(
      `Paused until ${say(end)}.`,
      later ? `Then quiet${state.until ? ` until ${say(state.until)}` : ""}.` : "",
      [
        { id: "resume", label: "Resume now", primary: true },
        { id: "change", label: "Change…" },
      ],
    )
  }
  if (state.quiet && state.until === null) {
    return line("Quiet all the time.", "Nothing will notify you.")
  }
  if (state.quiet && state.until !== null) {
    const until = say(state.until)
    return line(
      `Quiet until ${until}.`,
      held > 0 ? `${held} came in and can wait.` : "Nothing has come in.",
      [{ id: "skip", label: "Notify me anyway" }],
      `“Notify me anyway” lasts until ${until}. The schedule stays as it is.`,
    )
  }
  if (state.skippedUntil !== null) {
    return line("Notifications are on.", `Quiet is skipped until ${say(state.skippedUntil)}.`, [
      { id: "unskip", label: "Go quiet again" },
      pause,
    ])
  }
  const next = state.next === null ? "No quiet times." : `Quiet from ${say(state.next)}.`
  return line("Notifications are on.", next, [pause])
}

// The choices for a pause: instants on this device's clock.
export function pauseTimes(now: Date): { label: string; at: Date }[] {
  const nine = (days: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 9)
  return [
    { label: "1 hour", at: new Date(now.getTime() + 3_600_000) },
    { label: "3 hours", at: new Date(now.getTime() + 3 * 3_600_000) },
    { label: "Until tomorrow", at: nine(1) },
    { label: "Until Monday", at: nine((8 - now.getDay()) % 7 || 7) },
  ]
}

// The message of the one push sent when quiet ends; null when nothing is left to say.
export function summaryText(needs: number, finished: number): string | null {
  const count = (n: number) => `${n} thread${n === 1 ? "" : "s"}`
  if (needs > 0 && finished > 0) {
    return `${count(needs)} need${needs === 1 ? "s" : ""} you, ${finished} finished`
  }
  if (needs > 0) return `${count(needs)} need${needs === 1 ? "s" : ""} you`
  return finished > 0 ? `${count(finished)} finished` : null
}
