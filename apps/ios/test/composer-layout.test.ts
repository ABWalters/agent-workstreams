import { expect, test } from "bun:test"
import { composerExpanded, dockHasKeyboard, pageBottom } from "../src/logic/composer-layout.ts"

test("the page ends at the composer's top edge, keyboard down or up", () => {
  expect(pageBottom({ composer: 110, keyboard: 0, safe: 34 })).toBe(144)
  expect(pageBottom({ composer: 110, keyboard: 336, safe: 34 })).toBe(446)
})

test("a page that keeps its own composer, or has a field focused, gets the whole screen", () => {
  expect(pageBottom({ composer: null, keyboard: 336, safe: 34 })).toBe(0)
})

test("the page's lists make room for the keyboard unless the composer's field has it", () => {
  expect(dockHasKeyboard({ focused: true, typing: false, keyboard: 336 })).toBe(true)
  expect(dockHasKeyboard({ focused: false, typing: false, keyboard: 336 })).toBe(false)
  expect(dockHasKeyboard({ focused: true, typing: true, keyboard: 336 })).toBe(false)
  expect(dockHasKeyboard({ focused: true, typing: false, keyboard: 0 })).toBe(false)
})

const idle = {
  reply: true,
  focused: false,
  text: false,
  pictures: false,
  dictation: "idle",
  error: false,
} as const

test("the composer rests as one row until there is something to do in it", () => {
  expect(composerExpanded(idle)).toBe(false)
  for (const busy of [
    { focused: true },
    { text: true },
    { pictures: true },
    { dictation: "recording" },
    { dictation: "transcribing" },
    { dictation: "failed" },
    { error: true },
  ] as const) {
    expect(composerExpanded({ ...idle, ...busy })).toBe(true)
  }
})

test("a page that takes no reply stays one row", () => {
  expect(composerExpanded({ ...idle, reply: false, text: true })).toBe(false)
})
