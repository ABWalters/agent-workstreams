import { expect, test } from "bun:test"
import { isWideLayout, WIDE } from "../src/logic/layout.ts"

test("two columns need a wide window in landscape", () => {
  expect(isWideLayout(1180, 820)).toBe(true) // iPad landscape: the list beside the page
  expect(isWideLayout(820, 1180)).toBe(false) // iPad portrait: one column, like a phone
  expect(isWideLayout(WIDE - 1, 500)).toBe(false) // a narrow Split View stays one column
  expect(isWideLayout(WIDE, WIDE)).toBe(false) // square is not landscape
})
