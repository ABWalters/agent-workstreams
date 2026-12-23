import { describe, expect, test } from "bun:test"
import {
  createOpening,
  lineAt,
  lineFrame,
  loaderLine,
  OPENING_DELAY_MS,
  OPENING_GIVE_UP_MS,
  OPENING_SLOW_MS,
  trailDash,
} from "../packages/core/src/index.ts"

function clock() {
  let now = 0
  let timers: { at: number; run: () => void }[] = []
  return {
    after(ms: number, run: () => void) {
      const timer = { at: now + ms, run }
      timers.push(timer)
      return () => {
        timers = timers.filter((t) => t !== timer)
      }
    },
    to(at: number) {
      for (;;) {
        const due = timers.filter((t) => t.at <= at).sort((a, b) => a.at - b.at)[0]
        if (!due) break
        timers = timers.filter((t) => t !== due)
        now = due.at
        due.run()
      }
      now = at
    },
  }
}

function opening(offline = () => false) {
  const time = clock()
  const made = createOpening({ offline, after: time.after })
  return { ...made, time, at: () => made.getSnapshot() }
}

describe("opening a page", () => {
  test("a quick page shows no loader at all", () => {
    const o = opening()
    o.begin()
    o.time.to(OPENING_DELAY_MS - 1)
    o.arrived()
    o.time.to(OPENING_GIVE_UP_MS)
    expect(o.at()).toEqual({ phase: "ready", shown: false })
  })

  test("loads, says it is slow, then gives up", () => {
    const o = opening()
    o.begin()
    expect(o.at().phase).toBe("waiting")
    o.time.to(OPENING_DELAY_MS)
    expect(o.at().phase).toBe("loading")
    o.time.to(OPENING_SLOW_MS)
    expect(o.at().phase).toBe("slow")
    o.time.to(OPENING_GIVE_UP_MS)
    expect(o.at().phase).toBe("failed")
  })

  test("a page that lands late still wins, and leaves from the loader", () => {
    const o = opening()
    o.begin()
    o.time.to(OPENING_SLOW_MS)
    o.arrived()
    expect(o.at()).toEqual({ phase: "ready", shown: true })
  })

  test("another read does not restart the clock, but Try again does", () => {
    const o = opening()
    o.begin()
    o.time.to(4000)
    o.begin()
    o.time.to(OPENING_SLOW_MS)
    expect(o.at().phase).toBe("slow")
    o.retry()
    expect(o.at().phase).toBe("loading")
    o.time.to(OPENING_SLOW_MS * 2 - 1)
    expect(o.at().phase).toBe("loading")
  })

  test("a failure without a network is offline", () => {
    const o = opening(() => true)
    o.begin()
    o.fail()
    expect(o.at().phase).toBe("offline")
    o.retry()
    expect(o.at().phase).toBe("loading")
  })
})

describe("the line", () => {
  const line = loaderLine(326)

  test("the orb goes once round and the trail never outruns what is drawn", () => {
    const start = lineFrame(line, 0)
    const early = lineFrame(line, 100)
    const second = lineFrame(line, line.duration + 100)
    expect(start.head).toBe(0)
    expect(trailDash(line, early, 250).array[0]).toBeCloseTo(early.head)
    expect(second.drawn).toBe(line.length)
    expect(trailDash(line, second, 250).array[0]).toBe(250)
    expect(second.x).toBeCloseTo(early.x)
  })

  test("a failed line is cut part way through the third row", () => {
    const point = lineAt(line, line.cut)
    expect(point.y).toBeCloseTo(14 + 2 * 42, 0)
    expect(point.x).toBeGreaterThan(34 + 21)
    expect(point.x).toBeLessThan(326 * 0.66)
  })
})
