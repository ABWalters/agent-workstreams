import { afterEach, describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen, tempHub } from "./support.ts"

const ask = '<Ask question="Which?"><Option id="a">A</Option><Option id="b">B</Option></Ask>'
const DAY = 86_400_000

let cleanup: () => void = () => {}
afterEach(() => cleanup())

// A hub whose clock the test moves.
function clockHub(leaseMs = 60_000) {
  const fixture = tempHub()
  let now = Date.parse("2026-12-01T10:00:00Z")
  const hub = new Hub(new Store(fixture.root), fixture.wake, {
    holdMs: 60_000,
    leaseMs,
    now: () => new Date(now),
  })
  cleanup = fixture.cleanup
  return { hub, root: fixture.root, advance: (ms: number) => (now += ms) }
}

describe("the inventory the cleanup skill reads", () => {
  test("reports ages, waiting time, open comments and the lease", async () => {
    const { hub, advance } = clockHub()
    hub.create({ title: "Old", id: "old", owner: "root" })
    hub.putBlock("old", "q", ask)
    submitSeen(hub, "old", [{ kind: "comment", block: "q", text: "Why?" }])
    advance(1000)
    hub.putBlock("old", "q2", ask)
    advance(10 * DAY + 1000)
    hub.create({ title: "Fresh", id: "fresh", owner: "root" })
    hub.renewLease("fresh", "sub")

    const all = hub.inventory()
    const old = all.find((e) => e.id === "old")
    expect(old).toMatchObject({
      ageDays: 10,
      waitingOnUser: true,
      waitingDays: 10,
      needsYou: 2,
      openComments: 1,
      leaseActive: false,
    })
    expect(old?.lastUserActivityAt).not.toBeNull()
    expect(all.find((e) => e.id === "fresh")).toMatchObject({
      ageDays: 0,
      waitingOnUser: false,
      waitingSince: null,
      leaseActive: true,
      holder: { session: "sub" },
    })
  })

  test("filters by state, age and waiting", () => {
    const { hub, advance } = clockHub()
    hub.create({ title: "Old", id: "old", owner: null })
    hub.putBlock("old", "q", ask)
    advance(20 * DAY + 1000)
    hub.create({ title: "New", id: "new", owner: null })
    hub.finish("new")

    const ids = (f: Parameters<Hub["inventory"]>[0]) => hub.inventory(f).map((e) => e.id)
    expect(ids({ olderThanDays: 14 })).toEqual(["old"])
    expect(ids({ waitingOnUser: true })).toEqual(["old"])
    expect(ids({ state: "finished" })).toEqual(["new"])
    expect(ids({ state: "archived" })).toEqual([])
  })

  test("reading the inventory writes nothing and renews no lease", () => {
    const { hub } = clockHub()
    hub.create({ title: "A", id: "a", owner: null })
    const before = JSON.stringify(hub.view("a"))
    hub.inventory()
    expect(JSON.stringify(hub.view("a"))).toBe(before)
    expect(hub.view("a").holder).toBeNull()
  })
})

describe("rename", () => {
  test("changes the title and summary without making the page look fresh", () => {
    const { hub, advance } = clockHub()
    hub.create({ title: "Fix bug", id: "bug", owner: null })
    advance(5 * DAY + 1000)
    const renamed = hub.rename("bug", { title: "Billing: retries", summary: "Waiting" })
    expect(renamed).toMatchObject({ title: "Billing: retries", summary: "Waiting" })
    expect(hub.inventory()[0]?.ageDays).toBe(5)
    expect(() => hub.rename("bug", { title: "  " })).toThrow("1 to 120")
  })
})

describe("archive and delete", () => {
  test("archive hides from Home and the default list, and unarchive restores", async () => {
    const { hub } = clockHub()
    hub.create({ title: "Spike", id: "spike", owner: null })
    hub.putBlock("spike", "notes", "Kept")

    hub.archiveWorkstream("spike", "abandoned")
    expect((await hub.home()).home).toEqual([])
    expect(hub.inventory()).toEqual([])
    expect(hub.inventory({ state: "archived" })[0]).toMatchObject({
      id: "spike",
      archived: { reason: "abandoned" },
    })
    expect(hub.view("spike").blocks).toHaveLength(1)

    hub.unarchiveWorkstream("spike")
    expect((await hub.home()).home).toHaveLength(1)
    expect(hub.inventory()[0]?.archived).toBeNull()
  })

  test("archive needs a reason, is not repeated, and refuses a live lease unless forced", () => {
    const { hub, advance } = clockHub(60_000)
    hub.create({ title: "Busy", id: "busy", owner: null })
    hub.renewLease("busy", "sub")
    expect(() => hub.archiveWorkstream("busy", "stale")).toThrow("being worked on")
    expect(() => hub.archiveWorkstream("busy", " ", true)).toThrow("reason")

    advance(61_000)
    hub.archiveWorkstream("busy", "stale")
    expect(() => hub.archiveWorkstream("busy", "again")).toThrow("already archived")
    expect(() => hub.unarchiveWorkstream("busy")).not.toThrow()
    expect(() => hub.unarchiveWorkstream("busy")).toThrow("not archived")

    hub.renewLease("busy", "sub")
    hub.archiveWorkstream("busy", "told to", true)
    expect(hub.inventory({ state: "archived" })).toHaveLength(1)
  })

  test("delete needs the workstream archived and its id repeated, then removes every file", () => {
    const { hub, root } = clockHub()
    hub.create({ title: "Junk", id: "junk", owner: null })
    hub.create({ title: "Keep", id: "keep", owner: null })

    expect(() => hub.deleteWorkstream("junk", "junk")).toThrow("archive junk first")
    expect(existsSync(`${root}/junk/page.json`)).toBe(true)

    hub.archiveWorkstream("junk", "empty test page")
    expect(() => hub.deleteWorkstream("junk", "keep")).toThrow("nothing was deleted")
    expect(() => hub.deleteWorkstream("junk", "")).toThrow("nothing was deleted")
    expect(existsSync(`${root}/junk/page.json`)).toBe(true)

    hub.deleteWorkstream("junk", "junk")
    expect(existsSync(`${root}/junk`)).toBe(false)
    expect(existsSync(`${root}/keep/page.json`)).toBe(true)
    expect(() => hub.get("junk")).toThrow("no workstream")
  })

  test("an unarchived workstream cannot be deleted, even with the right confirm", () => {
    const { hub } = clockHub()
    hub.create({ title: "Live", id: "live", owner: null })
    hub.archiveWorkstream("live", "x")
    hub.unarchiveWorkstream("live")
    expect(() => hub.deleteWorkstream("live", "live")).toThrow("archive live first")
  })

  test("a delivery in flight does not bring a deleted workstream back", async () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    let hub!: Hub
    hub = new Hub(
      new Store(fixture.root),
      async () => {
        hub.deleteWorkstream("gone", "gone")
        return { delivered: true }
      },
      { holdMs: 60_000 },
    )
    hub.create({ title: "Gone", id: "gone", owner: "root" })
    hub.putBlock("gone", "q", ask)
    submitSeen(hub, "gone", [{ kind: "comment", block: "q", text: "Why?" }])
    hub.archiveWorkstream("gone", "done")
    await hub.flushHeld()
    expect(existsSync(`${fixture.root}/gone`)).toBe(false)
  })
})

describe("rename limits", () => {
  test("applies the same title and summary limits as create", () => {
    const { hub } = clockHub()
    hub.create({ title: "Bug", id: "bug", owner: null })
    expect(() => hub.rename("bug", { title: "a\nb" })).toThrow()
    expect(() => hub.rename("bug", { summary: "x".repeat(2000) })).toThrow()
  })
})
