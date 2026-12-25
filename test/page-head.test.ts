import { describe, expect, test } from "bun:test"
import type { PageResponse, SentSend } from "@threadwrangler/contract"
import { clock, pageHead } from "@threadwrangler/core"

const now = new Date("2026-12-21T12:00:00")
const at = "2026-12-21T07:00:00"
const thread = {
  id: "tiles",
  title: "Offline tiles",
  summary: "Pick the zoom levels",
  state: "active",
  createdAt: at,
  updatedAt: at,
}
const view = (over: Record<string, unknown> = {}, w: Record<string, unknown> = {}) =>
  ({
    thread: { ...thread, ...w },
    turn: { turn: "you", since: at },
    session: { id: "s", title: "Tile packer", project: "field-maps", status: "online" },
    stale: null,
    stopped: null,
    archives: [],
    events: [],
    ...over,
  }) as unknown as PageResponse

describe("what the bar says about a page", () => {
  test("whose turn it is, since when, and the session", () => {
    const head = pageHead(view(), [], now)
    expect(head).toMatchObject({ tone: "needs", status: "Waiting on you", time: clock(at) })
    expect(head.since).toBe(`Waiting on you since ${clock(at)}`)
    expect(head.session).toBe("Tile packer")
    expect(head.owner).toBe("Tile packer · field-maps")
    expect(head.summary).toBe("Pick the zoom levels")
  })

  test("a send on its way hands the turn to the agent, an unsent one does not", () => {
    const send = { id: "b", at, state: "held", ackedAt: null } as SentSend
    expect(pageHead(view(), [send], now).status).toBe("With agent")
    expect(pageHead(view(), [{ ...send, unsent: true } as SentSend], now).tone).toBe("needs")
  })

  test("a quiet agent's idle time is in the menu, not the bar", () => {
    const idle = view({ turn: { turn: "agent", since: at }, stale: { since: at, minutes: 180 } })
    const head = pageHead(idle, [], now)
    expect(head.status).toBe("With agent")
    expect(head.since).toBe(`With agent since ${clock(at)}, idle 5 h`)
  })

  test("a snoozed thread says when it is back, briefly", () => {
    const until = (value: string | null) =>
      pageHead(view({}, { snoozed: { until: value, at } }), [], now).status
    expect(until("2026-12-23T09:00:00")).toBe("Snoozed · Wed")
    expect(until("2026-12-21T15:00:00")).toBe(`Snoozed · ${clock("2026-12-21T15:00:00")}`)
    expect(until("2027-01-04T09:00:00")).toBe("Snoozed · 4 Jan")
    expect(until(null)).toBe("Snoozed")
  })

  test("a finished page has no summary of its own in the menu", () => {
    const head = pageHead(view({}, { state: "finished" }), [], now)
    expect(head).toMatchObject({ tone: "finished", status: "Finished", summary: null })
  })

  test("an ended session says so, and no session is named as none", () => {
    const gone = { id: "s", title: "Tile packer", project: "field-maps", status: "gone" }
    expect(pageHead(view({ session: gone }), [], now).sessionState).toBe("ended")
    expect(pageHead(view({ session: null }), [], now).session).toBe("No session")
  })
})
