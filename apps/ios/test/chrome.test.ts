import { describe, expect, test } from "bun:test"
import { isReading, move } from "../src/logic/chrome.ts"

const at = (path: string) => `https://hub.example.com${path}`

describe("a link inside a page", () => {
  test("home and another thread become native navigation", () => {
    expect(move(at("/"), "/thread/garden")).toEqual({ to: "home" })
    expect(move(at("/thread/kite"), "/thread/garden")).toEqual({ to: "page", id: "kite" })
  })

  test("the page itself and its anchors stay", () => {
    expect(move(at("/thread/garden#ask"), "/thread/garden")).toEqual({ to: "stay" })
    expect(move(at("/p/abc"), "/p/abc")).toEqual({ to: "stay" })
  })

  test("no other part of the hub loads in the web view", () => {
    for (const path of ["/#snoozed", "/?sessions=a", "/index.html", "/card.html", "/thread/a/b"]) {
      expect(move(at(path), "/thread/garden")).toEqual({ to: "home" })
    }
    expect(move(at("/thread/garden?archive=1"), "/thread/garden")).toEqual({ to: "stay" })
  })

  test("a push redirect opens the native thread screen", () => {
    expect(move(at("/thread/garden"), "/p/abc")).toEqual({ to: "page", id: "garden" })
  })
})

test("the app gets out of the way only while a file is open", () => {
  expect(isReading(at("/thread/garden#file-0123456789ab"))).toBe(true)
  expect(isReading(at("/thread/garden#ask"))).toBe(false)
  expect(isReading(at("/thread/garden"))).toBe(false)
})
