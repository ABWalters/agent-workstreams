// Checks a settings change from a client: known fields only, each within bounds.
import type { SettingsPatch } from "@threadwrangler/contract"
import { isZone } from "@threadwrangler/core"
import { HubError } from "@threadwrangler/rules"

const MAX_WINDOWS = 10
const MAX_PAUSE_MS = 62 * 86_400_000

const fail = (what: string): never => {
  throw new HubError(`settings: ${what}`)
}

const int = (value: unknown, min: number, max: number, what: string): number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
    ? (value as number)
    : fail(`${what} must be a whole number from ${min} to ${max}`)

const days = (value: unknown, what: string): number[] => {
  if (!Array.isArray(value)) return fail(`${what} must be a list of days`)
  return [...new Set(value.map((d) => int(d, 0, 6, what)))].sort()
}

const object = (value: unknown, what: string): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : fail(`${what} must be an object`)

const bool = (value: unknown, what: string): boolean =>
  typeof value === "boolean" ? value : fail(`${what} must be true or false`)

const fields: Record<keyof SettingsPatch, (value: unknown, now: number) => unknown> = {
  quietDays: (v) => days(v, "quietDays"),
  windows: (v) => {
    if (!Array.isArray(v) || v.length > MAX_WINDOWS) {
      return fail(`windows must be a list of at most ${MAX_WINDOWS}`)
    }
    return v.map((raw) => {
      const w = object(raw, "a window")
      return {
        days: days(w.days, "a window's days"),
        from: int(w.from, 0, 1439, "from"),
        to: int(w.to, 0, 1439, "to"),
      }
    })
  },
  after: (v) => (v === "summary" || v === "nothing" ? v : fail("after is summary or nothing")),
  zoneMode: (v) => (v === "auto" || v === "fixed" ? v : fail("zoneMode is auto or fixed")),
  deviceZone: (v) =>
    typeof v === "string" && v.length <= 64 && isZone(v) ? v : fail("unknown time zone"),
  notify: (v) => {
    const n = object(v, "notify")
    return {
      ...(n.needs === undefined ? {} : { needs: bool(n.needs, "needs") }),
      ...(n.finished === undefined ? {} : { finished: bool(n.finished, "finished") }),
    }
  },
  pauseUntil: (v, now) => {
    if (v === null) return null
    const at = typeof v === "string" ? Date.parse(v) : Number.NaN
    if (!(at > now && at - now <= MAX_PAUSE_MS)) return fail("pauseUntil must be a time ahead")
    return new Date(at).toISOString()
  },
  skip: (v) => bool(v, "skip"),
  nudgeMinutes: (v) => int(v, 5, 1440, "nudgeMinutes"),
  undoSeconds: (v) => int(v, 3, 60, "undoSeconds"),
  tidyRead: (v) => bool(v, "tidyRead"),
  tidyUnreadDays: (v) => int(v, 0, 90, "tidyUnreadDays"),
  tidyNudgeHours: (v) => int(v, 0, 168, "tidyNudgeHours"),
  tidySilentDays: (v) => int(v, 0, 30, "tidySilentDays"),
  languages: (v) =>
    Array.isArray(v) && v.length <= 10 && v.every((l) => /^[a-z]{2,3}$/.test(String(l)))
      ? [...new Set(v)]
      : fail("languages must be a list of language codes"),
  model: (v) =>
    typeof v === "string" && /^[A-Za-z0-9._:-]{1,80}$/.test(v) ? v : fail("that is no model name"),
}

export function check(input: Record<string, unknown>, now: number): SettingsPatch {
  const out: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(input)) {
    const field = Object.hasOwn(fields, name) ? fields[name as keyof SettingsPatch] : undefined
    if (!field) fail(`unknown field "${name.slice(0, 40)}"`)
    else out[name] = field(value, now)
  }
  return out as SettingsPatch
}
