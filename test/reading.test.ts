import { describe, expect, test } from "bun:test"
import { createReadPause, MAX_READ_MS, MIN_READ_MS, readMs } from "@threadwrangler/core"

const view = { top: 0, bottom: 600 }
const short = { id: "a", box: { top: 100, bottom: 300 }, words: 5 }

describe("when a block counts as read", () => {
  test("the pause is 2 to 6 seconds, longer for longer blocks", () => {
    expect(readMs(5)).toBe(MIN_READ_MS)
    expect(readMs(40)).toBeGreaterThan(MIN_READ_MS)
    expect(readMs(500)).toBe(MAX_READ_MS)
  })

  test("it must stay in view for the whole pause; scrolling away starts again", () => {
    const pause = createReadPause()
    expect(pause([short], view, 1500)).toEqual([])
    pause([{ ...short, box: { top: 700, bottom: 900 } }], view, 200)
    expect(pause([short], view, 1500)).toEqual([])
    expect(pause([short], view, 500)).toEqual(["a"])
  })

  test("a new version of a block starts its pause again", () => {
    const pause = createReadPause()
    expect(pause([{ ...short, version: 1 }], view, 1800)).toEqual([])
    expect(pause([{ ...short, version: 2 }], view, 200)).toEqual([])
    expect(pause([{ ...short, version: 2 }], view, 1800)).toEqual(["a"])
  })

  test("a block off screen or under the reply box is never read", () => {
    const pause = createReadPause()
    for (const box of [
      { top: 700, bottom: 900 },
      { top: -400, bottom: -100 },
      { top: 400, bottom: 700 },
    ]) {
      expect(pause([{ ...short, box }], view, 60_000)).toEqual([])
    }
  })

  test("a block taller than the screen counts once its end has been visible", () => {
    const pause = createReadPause()
    const tall = { id: "t", box: { top: -900, bottom: 500 }, words: 5 }
    expect(pause([tall], view, MIN_READ_MS)).toEqual(["t"])
  })

  test("a short block whose start was never on screen does not count", () => {
    const pause = createReadPause()
    const passed = { ...short, box: { top: -50, bottom: 150 } }
    expect(pause([passed], view, MIN_READ_MS)).toEqual([])
  })
})
