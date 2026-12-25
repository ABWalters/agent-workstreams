import { expect, test } from "bun:test"
import { dragged } from "../src/logic/press.ts"

const down = { pageX: 100, pageY: 200 }

test("a finger that barely moved tapped; one that travelled, either way, dragged", () => {
  expect(dragged(down, { pageX: 104, pageY: 203 })).toBe(false)
  expect(dragged(down, { pageX: 60, pageY: 200 })).toBe(true)
  expect(dragged(down, { pageX: 100, pageY: 230 })).toBe(true)
  // A press with no finger behind it, as a screen reader's.
  expect(dragged(null, down)).toBe(false)
})
