import { expect, test } from "bun:test"
import { scaledPoints } from "../src/logic/type-scale.ts"

const SIZES = Array.from({ length: 31 }, (_, i) => i + 10) // 10pt to 40pt

test("an iPhone keeps every size and line height", () => {
  for (const points of SIZES) expect(scaledPoints(points, false)).toBe(points)
})

test("an iPad sets body text at 17pt and moves the other steps with it", () => {
  expect(scaledPoints(15, true)).toBe(17) // body
  expect(scaledPoints(13, true)).toBe(15) // small
  expect(scaledPoints(22, true)).toBe(25) // heading
  expect(scaledPoints(32, true)).toBe(36) // title
  expect(scaledPoints(23, true)).toBe(26) // body line height
  expect(scaledPoints(36, true)).toBe(41) // title line height
})

test("an iPad makes every size larger, never smaller or the same", () => {
  for (const points of SIZES) expect(scaledPoints(points, true)).toBeGreaterThan(points)
})
