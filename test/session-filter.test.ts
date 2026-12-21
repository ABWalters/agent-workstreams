import { describe, expect, test } from "bun:test"
import type { HomeEntry } from "../src/shared/types.ts"
import {
  filterEntries,
  initialSessions,
  lastSegment,
  searchWith,
  sessionsFromUrl,
} from "../src/ui/sessionFilter.ts"

// A stand-in for localStorage: what a reload on this browser would find.
function memory(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
  } as Storage
}

const entry = (id: string, owner: string | null): HomeEntry => ({
  workstream: {
    id,
    title: id,
    state: "active",
    summary: "",
    owner,
    createdBy: owner,
    createdAt: "2026-12-21T10:00:00Z",
    updatedAt: "2026-12-21T10:00:00Z",
  },
  turn: { turn: "agent", since: null },
  needsYou: 0,
  latestNote: null,
  question: null,
  blocks: [],
  sent: null,
  stale: null,
  nudge: null,
})

describe("Home session filter", () => {
  test("keeps only the workstreams of the named sessions", () => {
    const entries = [
      entry("a", "ses_x"),
      entry("b", "ses_y"),
      entry("c", "ses_z"),
      entry("d", null),
    ]

    expect(filterEntries(entries, ["ses_x", "ses_y"]).map((e) => e.workstream.id)).toEqual([
      "a",
      "b",
    ])
    expect(filterEntries(entries, []).map((e) => e.workstream.id)).toEqual(["a", "b", "c", "d"])
  })

  test("a workstream with no session is hidden once any session is chosen", () => {
    expect(filterEntries([entry("d", null)], ["ses_x"])).toEqual([])
  })

  test("the URL names the sessions and survives a round trip", () => {
    const search = searchWith("?other=1", ["ses_x", "ses_y"])

    expect(search).toBe("?other=1&sessions=ses_x%2Cses_y")
    expect(sessionsFromUrl(search)).toEqual(["ses_x", "ses_y"])
    expect(searchWith(search, [])).toBe("?other=1")
  })

  test("a URL filter wins over the remembered choice, even when it is empty", () => {
    const stored = memory({ "status-hub:home-sessions": JSON.stringify(["ses_old"]) })

    expect(initialSessions("?sessions=ses_x", stored)).toEqual(["ses_x"])
    expect(initialSessions("?sessions=", stored)).toEqual([])
    expect(initialSessions("", stored)).toEqual(["ses_old"])
  })

  test("a damaged stored choice is ignored", () => {
    expect(initialSessions("", memory({ "status-hub:home-sessions": "{nope" }))).toEqual([])
  })

  test("a directory reads as its last segment", () => {
    expect(lastSegment("/home/user/dev/trail-notes/")).toBe("trail-notes")
    expect(lastSegment("")).toBe("")
  })
})
