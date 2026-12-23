import { describe, expect, test } from "bun:test"
import type { HomeEntry, HomeResponse } from "@status-hub/contract"
import {
  afterLeaving,
  comingBack,
  createHome,
  createSendNext,
  deriveHome,
  deskKey,
  deskList,
  deskRow,
  type Ports,
  sameSession,
  stepId,
} from "@status-hub/core"

const entry = (id: string, over: Partial<HomeEntry> = {}, more: object = {}): HomeEntry =>
  ({
    workstream: {
      id,
      title: id,
      state: "active",
      summary: `${id} summary`,
      owner: "a",
      updatedAt: "2026-12-23T10:00:00Z",
      ...more,
    },
    turn: { turn: "agent", since: null },
    needsYou: 0,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: null,
    nudge: null,
    ...over,
  }) as HomeEntry

const asking = (id: string, needsYou = 1) =>
  entry(id, { turn: { turn: "you", since: null }, needsYou })

const home = (entries: HomeEntry[], away: HomeEntry[] = []) =>
  deriveHome({ home: entries, sessions: [], requests: [], away } as HomeResponse, [], {
    tab: "needs",
    awayView: null,
  })

describe("the desk", () => {
  test("choosing a tab leaves the snoozed list", () => {
    const home = createHome({ storage: { get: () => null, set: () => {} } } as unknown as Ports, {
      search: "",
      hash: "#snoozed",
    })
    expect(home.getSnapshot().awayView).toBe("snoozed")
    home.choose("moving")
    expect(home.getSnapshot()).toMatchObject({ awayView: null, tab: "moving" })
  })

  test("lists the open tab, and keeps what the agent has beside it", () => {
    const state = home([asking("tiles"), entry("pump")])
    expect(deskList(state).map((e) => e.workstream.id)).toEqual(["tiles"])
    expect(state.moving.map((e) => e.workstream.id)).toEqual(["pump"])
  })

  test("a row counts only more than one item, and unread changes make it bold", () => {
    expect(deskRow(asking("a")).alert).toBeNull()
    expect(deskRow(asking("a", 3)).alert).toBe("3 need you")
    const changed = entry("b", { changes: { opened: true, fresh: 1, updated: 0 } })
    expect(deskRow(changed).unread).toBe(true)
    expect(deskRow(asking("a")).unread).toBe(false)
  })

  test("steps through the list and stops at its ends", () => {
    const ids = ["a", "b", "c"]
    expect(stepId(ids, null, 1)).toBe("a")
    expect(stepId(ids, "a", 1)).toBe("b")
    expect(stepId(ids, "a", -1)).toBe("a")
    expect(stepId(ids, "c", 1)).toBe("c")
  })

  test("leaving a row opens the one under it, else the one above", () => {
    expect(afterLeaving(["a", "b", "c"], "b")).toBe("c")
    expect(afterLeaving(["a", "b"], "b")).toBe("a")
    expect(afterLeaving(["a"], "a")).toBeNull()
  })

  test("says when a snoozed workstream is back", () => {
    const later = entry("seed", {}, { snoozed: { at: "", until: "2026-12-24T09:00:00", open: [] } })
    const reply = entry("choir", {}, { snoozed: { at: "", open: [] } })
    const rows = comingBack(home([], [reply, later]), new Date("2026-12-23T12:00:00"))
    expect(rows.map((r) => [r.id, r.when])).toEqual([
      ["seed", "tomorrow 09:00"],
      ["choir", "on a reply"],
    ])
  })

  test("names the same session's other unfinished workstreams", () => {
    const entries = [
      asking("a"),
      entry("b"),
      entry("done", {}, { state: "finished" }),
      entry("other", {}, { owner: "z" }),
    ]
    expect(sameSession(entries, "a").map((e) => e.workstream.id)).toEqual(["b"])
  })

  test("keys do nothing in a field or with a modifier", () => {
    const page = { tagName: "BODY" }
    expect(deskKey({ key: "j", target: page })).toEqual({ do: "next" })
    expect(deskKey({ key: "3", target: page })).toEqual({ do: "pick", index: 2 })
    expect(deskKey({ key: "0", target: page })).toBeNull()
    expect(deskKey({ key: "j", target: { tagName: "TEXTAREA" } })).toBeNull()
    expect(deskKey({ key: "c", metaKey: true, target: page })).toBeNull()
  })

  test("send and open next moves only when asked", () => {
    const opened: string[] = []
    const next = createSendNext({ leaving: () => "/w/b", open: (href) => opened.push(href) })
    next.sent()
    next.arm()
    next.disarm()
    next.sent()
    expect(opened).toEqual([])
    next.arm()
    next.sent()
    next.sent()
    expect(opened).toEqual(["/w/b"])
  })
})
