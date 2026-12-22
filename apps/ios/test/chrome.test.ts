import { describe, expect, test } from "bun:test"
import { move } from "../src/logic/chrome.ts"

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

  test("a push redirect opens the native workstream screen", () => {
    expect(move(at("/w/garden"), "/p/abc")).toEqual({ to: "page", id: "garden" })
  })
})
