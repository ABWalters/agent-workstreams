import { describe, expect, test } from "bun:test"
import {
  canOpenOutside,
  decide,
  parseHubAddress,
  pushPath,
  threadFromLink,
} from "../src/logic/links.ts"

const HUB = "https://hub.example.com"

describe("hub address", () => {
  test("takes a bare name or an https origin", () => {
    expect(parseHubAddress(" hub.example.com ")).toBe(HUB)
    expect(parseHubAddress(`${HUB}/`)).toBe(HUB)
    expect(parseHubAddress("hub.example.com:8443")).toBe(`${HUB}:8443`)
  })
  test("refuses anything else", () => {
    for (const bad of [
      "",
      "http://hub.example.com",
      `${HUB}/thread/a`,
      "https://a:@hub.example.com",
    ]) {
      expect(parseHubAddress(bad)).toBeNull()
    }
  })
})

describe("navigation", () => {
  test("the main frame stays on the exact hub origin", () => {
    expect(decide(`${HUB}/thread/a`, true, HUB)).toBe("allow")
    for (const url of [
      "https://hub.example.com.evil.test/",
      "https://sub.hub.example.com/",
      "http://hub.example.com/",
      `${HUB}:444/`,
      "https://hub.example.com:@evil.test/",
      "mailto:someone@example.com",
    ]) {
      expect(decide(url, true, HUB)).toBe("external")
    }
  })
  test("hub assets leave the main frame", () => {
    expect(decide(`${HUB}/api/threads/a/assets/x.html`, true, HUB)).toBe("external")
  })
  test("other schemes go nowhere", () => {
    for (const url of ["file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "tel:1"]) {
      expect(decide(url, true, HUB)).toBe("deny")
      expect(canOpenOutside(url)).toBe(false)
    }
  })
  test("a frame loads the hub only and never opens the browser", () => {
    expect(decide(`${HUB}/api/uploads/a.html`, false, HUB)).toBe("allow")
    expect(decide("https://evil.test/", false, HUB)).toBe("deny")
    expect(decide("mailto:a@example.com", false, HUB)).toBe("deny")
  })
})

describe("links", () => {
  test("only threadwrangler://thread/<id>", () => {
    expect(threadFromLink("threadwrangler://thread/my-work")).toBe("my-work")
    for (const bad of [
      "threadwrangler://thread/",
      "threadwrangler://thread/../x",
      "threadwrangler://thread/a/b",
      "threadwrangler://thread/a?x=1",
      "threadwrangler://settings",
      "https://thread/a",
    ]) {
      expect(threadFromLink(bad)).toBeNull()
    }
  })
  test("a push carries only a reference", () => {
    expect(pushPath({ ref: "0123456789abcdef01234567" })).toBe("/p/0123456789abcdef01234567")
    expect(pushPath({ ref: "../api" })).toBeNull()
    expect(pushPath(null)).toBeNull()
  })
})
