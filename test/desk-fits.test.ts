import { expect, test } from "bun:test"
import { fitsDesk } from "../src/ui/desk/useDesk.ts"

const desktop = { touch: false, native: false }
const tablet = { touch: true, native: false }

test("a desktop window keeps the desk at any height, as before", () => {
  expect(fitsDesk({ ...desktop, wide: true, landscape: true })).toBe(true)
  expect(fitsDesk({ ...desktop, wide: true, landscape: false })).toBe(true)
  expect(fitsDesk({ ...desktop, wide: false, landscape: true })).toBe(false)
})

test("a touch screen needs the desk width and landscape", () => {
  expect(fitsDesk({ ...tablet, wide: true, landscape: true })).toBe(true) // iPad landscape
  expect(fitsDesk({ ...tablet, wide: true, landscape: false })).toBe(false) // iPad portrait
  expect(fitsDesk({ ...tablet, wide: false, landscape: true })).toBe(false)
})

test("the native app never gets the desk", () => {
  expect(fitsDesk({ touch: false, native: true, wide: true, landscape: true })).toBe(false)
})
