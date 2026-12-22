import { expect, test } from "bun:test"
import { pageBottom } from "../src/logic/composer-layout.ts"

test("the page ends at the composer's top edge, keyboard down or up", () => {
  expect(pageBottom({ composer: 110, keyboard: 0, safe: 34 })).toBe(144)
  expect(pageBottom({ composer: 110, keyboard: 336, safe: 34 })).toBe(446)
})

test("a page that keeps its own composer, or has a field focused, gets the whole screen", () => {
  expect(pageBottom({ composer: null, keyboard: 336, safe: 34 })).toBe(0)
})
