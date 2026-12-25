// When it is quiet. Pure time math over the quiet rules, used by the hub (to hold pushes) and by
// the clients (to say it). Wall-clock times are read in the rules' zone, so 22:00 stays 22:00
// when the clocks change.
import type { QuietRules } from "@threadwrangler/contract"

const MINUTE = 60_000
const DAY = 86_400_000
// How far ahead the schedule is unrolled: more than a week, so "always quiet" can be told apart.
const AHEAD = 10

export type Span = { start: number; end: number }

export type Wall = { day: number; minutes: number }

const formats = new Map<string, Intl.DateTimeFormat>()

function formatFor(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone)
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
    formats.set(zone, format)
  }
  return format
}

export function isZone(zone: string): boolean {
  try {
    formatFor(zone)
    return true
  } catch {
    return false
  }
}

// The wall clock in `zone` at `at`, written as if it were UTC, to the minute.
function wallMs(zone: string, at: number): number {
  const parts = formatFor(zone).format(at).match(/\d+/g)
  const [month, day, year, hour, minute] = (parts ?? []).map(Number) as number[]
  return Date.UTC(year as number, (month as number) - 1, day, (hour as number) % 24, minute)
}

// Weekday (Monday 0) and minutes after midnight in `zone`.
export function wallAt(zone: string, at: number): Wall {
  const wall = new Date(wallMs(zone, at))
  return {
    day: (wall.getUTCDay() + 6) % 7,
    minutes: wall.getUTCHours() * 60 + wall.getUTCMinutes(),
  }
}

// The instant a wall-clock time names. A time the clocks skip moves forward by the skip; a time
// that happens twice means the first.
export function instantOf(zone: string, wall: number): number {
  const offset = (at: number) => wallMs(zone, at) - Math.floor(at / MINUTE) * MINUTE
  const before = wall - offset(wall - DAY)
  const after = wall - offset(wall + DAY)
  const real = [before, after].filter((at) => wallMs(zone, at) === wall)
  return real.length > 0 ? Math.min(...real) : before
}

// Overlapping and touching spans count as one.
function merge(spans: Span[]): Span[] {
  const out: Span[] = []
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1]
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end)
    else out.push({ ...span })
  }
  return out
}

// The scheduled quiet times around `now`, from the day before to AHEAD days on.
function scheduled(rules: QuietRules, now: number): Span[] {
  const today = Math.floor(wallMs(rules.zone, now) / DAY) * DAY
  const spans: Span[] = []
  const add = (from: number, to: number) => {
    const start = instantOf(rules.zone, from)
    const end = instantOf(rules.zone, to)
    if (end > start) spans.push({ start, end })
  }
  for (let offset = -1; offset <= AHEAD; offset++) {
    const date = today + offset * DAY
    const weekday = (new Date(date).getUTCDay() + 6) % 7
    if (rules.quietDays.includes(weekday)) add(date, date + DAY)
    for (const w of rules.windows) {
      if (!w.days.includes(weekday)) continue
      const to = w.to <= w.from ? w.to + 24 * 60 : w.to
      add(date + w.from * MINUTE, date + to * MINUTE)
    }
  }
  return merge(spans)
}

export type QuietState = {
  // Set while nothing may notify.
  quiet: boolean
  // When that ends; null while quiet means it never does.
  until: number | null
  // Why: a pause the user set, or the schedule.
  paused: boolean
  // The scheduled quiet time being skipped by "Notify me anyway".
  skippedUntil: number | null
  // When the next quiet time starts, if it is not quiet now.
  next: number | null
}

export function quietState(rules: QuietRules, now: number): QuietState {
  const plan = scheduled(rules, now)
  const horizon = now + (AHEAD - 2) * DAY
  const current = plan.find((s) => s.start <= now && now < s.end)
  const skip = rules.skipUntil ? Date.parse(rules.skipUntil) : 0
  const skipping = skip > now
  const pause = rules.pauseUntil ? Date.parse(rules.pauseUntil) : 0
  const paused = pause > now
  const rest = skipping ? plan.filter((s) => s.end > skip) : plan
  const spans = merge([
    ...rest.map((s) => ({ start: Math.max(s.start, skipping ? skip : s.start), end: s.end })),
    ...(paused ? [{ start: now, end: pause }] : []),
  ])
  const quiet = spans.find((s) => s.start <= now && now < s.end)
  return {
    quiet: quiet !== undefined,
    until: quiet && quiet.end < horizon ? quiet.end : null,
    paused,
    skippedUntil: skipping && current ? Math.min(skip, current.end) : null,
    next: quiet ? null : (spans.find((s) => s.start > now)?.start ?? null),
  }
}

// The current week, Monday first, as fractions of it: what is quiet, and where now is.
export function weekLine(
  rules: QuietRules,
  now: number,
): { quiet: [number, number][]; now: number } {
  const wall = wallAt(rules.zone, now)
  const at = (wall.day * 1440 + wall.minutes) / 10_080
  const quiet: [number, number][] = []
  for (let day = 0; day < 7; day++) {
    const spans: [number, number][] = []
    if (rules.quietDays.includes(day)) spans.push([0, 1440])
    for (const w of rules.windows) {
      const crosses = w.to <= w.from
      if (w.days.includes(day)) spans.push([w.from, crosses ? 1440 : w.to])
      if (crosses && w.days.includes((day + 6) % 7)) spans.push([0, w.to])
    }
    for (const span of merge(spans.map(([start, end]) => ({ start, end })))) {
      if (span.end > span.start) {
        quiet.push([(day * 1440 + span.start) / 10_080, (day * 1440 + span.end) / 10_080])
      }
    }
  }
  return { quiet, now: at }
}
