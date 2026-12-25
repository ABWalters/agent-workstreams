// The quiet rules as time math: zones, clock changes, windows over midnight, pause and skip.
import { describe, expect, test } from "bun:test"
import type { QuietRules, Settings } from "@threadwrangler/contract"
import { quietHeadline, quietState, summaryText, weekLine } from "@threadwrangler/core"

const rules = (over: Partial<QuietRules> = {}): QuietRules => ({
  quietDays: [],
  windows: [],
  zone: "Europe/London",
  pauseUntil: null,
  skipUntil: null,
  ...over,
})
const at = (iso: string) => Date.parse(iso)
const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString().slice(0, 16))
const NIGHTS = { days: [0, 1, 2, 3, 4, 5, 6], from: 22 * 60, to: 7 * 60 }

describe("quiet times", () => {
  test("a window over midnight belongs to the day it starts", () => {
    // 2026-12-18 is a Friday.
    const friday = rules({ windows: [{ days: [4], from: 22 * 60, to: 7 * 60 }] })
    expect(iso(quietState(friday, at("2026-12-19T06:59Z")).until)).toBe("2026-12-19T07:00")
    expect(quietState(friday, at("2026-12-19T07:00Z")).quiet).toBe(false)
    expect(quietState(friday, at("2026-12-18T06:00Z")).quiet).toBe(false)
    expect(iso(quietState(friday, at("2026-12-18T12:00Z")).next)).toBe("2026-12-18T22:00")
  })

  test("times that touch or overlap are one quiet time", () => {
    const weekend = rules({ quietDays: [5, 6], windows: [NIGHTS] })
    expect(iso(quietState(weekend, at("2026-12-18T23:00Z")).until)).toBe("2026-12-21T07:00")
  })

  test("local time is the zone's, and a different zone moves it", () => {
    const tokyo = rules({ zone: "Asia/Tokyo", windows: [NIGHTS] })
    expect(iso(quietState(tokyo, at("2026-12-16T13:00Z")).until)).toBe("2026-12-16T22:00")
    expect(quietState(rules({ windows: [NIGHTS] }), at("2026-12-16T13:00Z")).quiet).toBe(false)
  })

  test("22:00 stays 22:00 when the clocks change, so the night is shorter or longer", () => {
    const nights = rules({ windows: [NIGHTS] })
    // Spring forward: 29 March 2026, 01:00 UTC. The night ends an hour sooner.
    expect(iso(quietState(nights, at("2026-03-28T22:30Z")).until)).toBe("2026-03-29T06:00")
    // Fall back: 25 October 2026.
    expect(iso(quietState(nights, at("2026-10-24T21:30Z")).until)).toBe("2026-10-25T07:00")
    // A start the clocks skip (01:30) moves forward instead of vanishing.
    const early = rules({ windows: [{ days: [6], from: 90, to: 180 }] })
    expect(quietState(early, at("2026-03-29T01:45Z")).quiet).toBe(true)
  })

  test("quiet all week never ends", () => {
    const always = rules({ quietDays: [0, 1, 2, 3, 4, 5, 6] })
    expect(quietState(always, at("2026-12-18T12:00Z"))).toMatchObject({ quiet: true, until: null })
  })

  test("a pause that ends during quiet hours stays quiet until they end", () => {
    const paused = rules({ windows: [NIGHTS], pauseUntil: "2026-12-16T23:00:00Z" })
    expect(iso(quietState(paused, at("2026-12-16T21:00Z")).until)).toBe("2026-12-17T07:00")
  })

  test("skipping lifts only the current quiet time", () => {
    const skipped = rules({ windows: [NIGHTS], skipUntil: "2026-12-17T07:00:00Z" })
    const state = quietState(skipped, at("2026-12-16T23:00Z"))
    expect(state.quiet).toBe(false)
    expect(iso(state.next)).toBe("2026-12-17T22:00")
  })

  test("the week line wraps Sunday night into Monday", () => {
    const sunday = rules({ windows: [{ days: [6], from: 1320, to: 420 }] })
    expect(weekLine(sunday, at("2026-12-16T12:00Z")).quiet).toEqual([
      [0, 420 / 10_080],
      [(6 * 1440 + 1320) / 10_080, 1],
    ])
  })

  test("the words", () => {
    const settings = {
      ...rules({ windows: [NIGHTS] }),
      notify: { needs: true, finished: false },
    } as Settings
    expect(quietHeadline(settings, at("2026-12-16T12:00Z")).sub).toBe("Quiet from 22:00.")
    expect(quietHeadline(settings, at("2026-12-16T23:00Z")).title).toBe("Quiet until 07:00.")
    expect(summaryText(3, 0)).toBe("3 threads need you")
    expect(summaryText(1, 2)).toBe("1 thread needs you, 2 finished")
    expect(summaryText(0, 0)).toBeNull()
  })
})
