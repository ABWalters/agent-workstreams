import { describe, expect, test } from "bun:test"
import { move } from "../src/logic/chrome.ts"

const at = (path: string) => `https://hub.example.com${path}`

describe("a link inside a page", () => {
  test("home and another workstream become native navigation", () => {
    expect(move(at("/"), "/w/garden")).toEqual({ to: "home" })
    expect(move(at("/w/kite"), "/w/garden")).toEqual({ to: "page", id: "kite" })
  })

  test("the page itself, its anchors and a push redirect stay", () => {
    expect(move(at("/w/garden#ask"), "/w/garden")).toEqual({ to: "stay" })
    expect(move(at("/w/garden"), "/p/abc")).toEqual({ to: "stay" })
    expect(move(at("/"), "/p/abc")).toEqual({ to: "home" })
  })
})
