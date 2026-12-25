import { describe, expect, test } from "bun:test"
import type { FileEntry } from "@threadwrangler/contract"
import {
  canOpenOutside,
  decide,
  parseHubAddress,
  pushed,
  threadFromLink,
  threadOfUrl,
} from "../src/logic/links.ts"
import { follow } from "../src/page/links.ts"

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

describe("a link on a native page", () => {
  const files = [{ id: "file:0123456789ab", path: "docs/plans/a.md" }] as FileEntry[]
  const to = (url: string, from?: string) => follow(url, HUB, "a", files, from)

  test("an attached file opens in the reader, from the page or from another file", () => {
    const file = { to: "file", id: "file:0123456789ab" } as const
    expect(to("docs/plans/a.md")).toEqual(file)
    expect(to("../plans/a.md#top", "docs/decisions/b.md")).toEqual(file)
  })
  test("a link to a heading or footnote stays in the app, on the page or in a file", () => {
    expect(to("#plan:the%20order")).toEqual({ to: "anchor", id: "plan:the order" })
    expect(to("#fn-plan-1", "docs/plans/a.md")).toEqual({ to: "anchor", id: "fn-plan-1" })
  })
  test("a relative link inside a file that is not attached goes nowhere", () => {
    expect(to("other.md", "docs/plans/a.md")).toEqual({ to: "nowhere" })
    expect(to("https://example.com/", "docs/plans/a.md").to).toBe("outside")
  })
})

describe("links", () => {
  test("a thread link may name its server", () => {
    expect(threadFromLink("threadwrangler://thread/my-work")).toEqual({ id: "my-work" })
    expect(threadFromLink("threadwrangler://thread/abc123/my-work")).toEqual({
      id: "my-work",
      server: "abc123",
    })
    for (const bad of [
      "threadwrangler://thread/",
      "threadwrangler://thread/../x",
      "threadwrangler://thread/a/b",
      "threadwrangler://thread/abc123/a/b",
      "threadwrangler://thread/a?x=1",
      "threadwrangler://settings",
      "https://thread/a",
    ]) {
      expect(threadFromLink(bad)).toBeNull()
    }
  })
  test("a push carries a reference and the server that sent it", () => {
    const ref = "0123456789abcdef01234567"
    expect(pushed({ ref, server: "abc123" })).toEqual({ ref, server: "abc123" })
    expect(pushed({ ref })).toEqual({ ref })
    expect(pushed({ ref: "home", server: "abc123" })).toBe("home")
    expect(pushed({ ref: "../api" })).toBeNull()
    expect(pushed(null)).toBeNull()
    expect(threadOfUrl("https://a.example.com/thread/my-work")).toBe("my-work")
    expect(threadOfUrl("https://a.example.com/")).toBeNull()
  })
})
