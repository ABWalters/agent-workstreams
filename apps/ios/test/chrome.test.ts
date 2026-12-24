import { describe, expect, test } from "bun:test"
import { isReading, move } from "../src/logic/chrome.ts"

const at = (path: string) => `https://hub.example.com${path}`

describe("a link inside a page", () => {
  test("home and another workstream become native navigation", () => {
    expect(move(at("/"), "/w/garden")).toEqual({ to: "home" })
    expect(move(at("/w/kite"), "/w/garden")).toEqual({ to: "page", id: "kite" })
  })

  test("the page itself and its anchors stay", () => {
    expect(move(at("/w/garden#ask"), "/w/garden")).toEqual({ to: "stay" })
    expect(move(at("/p/abc"), "/p/abc")).toEqual({ to: "stay" })
  })

  test("no other part of the hub loads in the web view", () => {
    for (const path of ["/#snoozed", "/?sessions=a", "/index.html", "/card.html", "/w/a/b"]) {
      expect(move(at(path), "/w/garden")).toEqual({ to: "home" })
    }
    expect(move(at("/w/garden?archive=1"), "/w/garden")).toEqual({ to: "stay" })
  })

  test("a push redirect opens the native workstream screen", () => {
    expect(move(at("/w/garden"), "/p/abc")).toEqual({ to: "page", id: "garden" })
  })
})

test("the app gets out of the way only while a file is open", () => {
  expect(isReading(at("/w/garden#file-0123456789ab"))).toBe(true)
  expect(isReading(at("/w/garden#ask"))).toBe(false)
  expect(isReading(at("/w/garden"))).toBe(false)
})
