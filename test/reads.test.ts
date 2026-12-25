import { afterEach, describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import type { ChangeEntry } from "@threadwrangler/contract"
import { MAX_REMOVED } from "@threadwrangler/rules"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen, tempHub } from "./support.ts"

let fixture: ReturnType<typeof tempHub>
afterEach(() => fixture.cleanup())

function page(...texts: string[]) {
  fixture = tempHub()
  const { hub } = fixture
  hub.create({ title: "Fair", owner: null })
  hub.putBlocks(
    "fair",
    texts.map((mdx, i) => ({ id: `b${i + 1}`, mdx })),
  )
  return hub
}

const entries = (hub: Hub) => hub.view("fair").changes.entries
const counts = (hub: Hub) => hub.list()[0]?.changes
const readAll = (hub: Hub) =>
  hub.markRead("fair", {
    action: "read",
    items: entries(hub)
      .filter((e) => !e.read)
      .map(({ id, version }) => ({ id, version })),
  })
const brief = (list: ChangeEntry[]) => list.map((e) => `${e.id}:${e.kind}:${e.read}`)
const words = (e: ChangeEntry | undefined) => JSON.stringify(e?.before?.tree)

describe("what changed since you last read", () => {
  test("a page never opened has no marks; opening it reads what is there", () => {
    const hub = page("Gates open at nine.")
    expect(hub.view("fair").changes).toEqual({ opened: false, entries: [] })
    hub.markRead("fair", { action: "open" })
    expect(hub.view("fair").changes).toEqual({ opened: true, entries: [] })
  })

  test("new, updated and removed blocks are compared with the text last read", () => {
    const hub = page("Gates open at nine.", "Parking on the lane.")
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "b1", "Gates open at ten.")
    hub.putBlock("fair", "b1", "Gates open at eleven.")
    hub.putBlock("fair", "b3", "A new stall.")
    hub.removeBlock("fair", "b2")

    expect(brief(entries(hub))).toEqual(["b1:updated:false", "b3:new:false", "b2:removed:false"])
    expect(words(entries(hub)[0])).toContain("nine")
    expect(entries(hub)[2]?.after).toBe("b1")
    expect(words(entries(hub)[2])).toContain("Parking")
    expect(counts(hub)).toEqual({ opened: true, fresh: 1, updated: 2 })
  })

  test("a removed block read and marked unread keeps its place", () => {
    const hub = page("Nine.", "Parking.", "Stalls.", "Money.")
    hub.markRead("fair", { action: "open" })
    hub.removeBlock("fair", "b2")
    readAll(hub)
    hub.putBlock("fair", "b1", "Ten.")
    readAll(hub)
    hub.markRead("fair", { action: "unread", ids: ["b2"] })
    expect(entries(hub).find((e) => e.id === "b2")?.after).toBe("b1")
  })

  test("an edit taken back is no change", () => {
    const hub = page("Nine.")
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "b1", "Ten.")
    hub.putBlock("fair", "b1", "Nine.")
    expect(entries(hub)).toEqual([])
  })

  test("a read counts only for the version shown", () => {
    const hub = page("Nine.")
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "b1", "Ten.")
    const shown = entries(hub)[0]?.version ?? 0
    hub.putBlock("fair", "b1", "Eleven.")
    hub.markRead("fair", { action: "read", items: [{ id: "b1", version: shown }] })
    expect(brief(entries(hub))).toEqual(["b1:updated:false"])
  })

  test("a read change keeps a lasting mark, and mark unread brings it back", () => {
    const hub = page("Nine.", "Gone soon.")
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "b1", "Ten.")
    hub.removeBlock("fair", "b2")
    readAll(hub)
    expect(brief(entries(hub))).toEqual(["b1:updated:true"])
    expect(words(entries(hub)[0])).toContain("Nine")

    hub.markRead("fair", { action: "unread", ids: ["b1", "b2"] })
    expect(brief(entries(hub))).toEqual(["b1:updated:false", "b2:removed:false"])
  })

  test("the lasting mark ends when the agent writes after the user's next send", async () => {
    const hub = page("Nine.", "Other.")
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "b1", "Ten.")
    readAll(hub)
    await Bun.sleep(2)
    submitSeen(hub, "fair", [{ kind: "reply", text: "Thanks" }])
    expect(brief(entries(hub))).toEqual(["b1:updated:true"])
    await Bun.sleep(2)
    hub.putBlock("fair", "b2", "Other, edited.")
    expect(brief(entries(hub))).toEqual(["b2:updated:false"])
  })

  test("the record is shared across restarts and a damaged one reads as never opened", () => {
    const hub = page("Nine.")
    hub.markRead("fair", { action: "open" })
    hub.putBlock("fair", "b1", "Ten.")
    const again = new Hub(new Store(fixture.root), fixture.wake)
    expect(brief(again.view("fair").changes.entries)).toEqual(["b1:updated:false"])
    writeFileSync(join(fixture.root, "fair", "reads.json"), "{")
    expect(again.view("fair").changes.opened).toBe(false)
  })

  test("the removed text kept is bounded", () => {
    const hub = page("Stays.")
    hub.markRead("fair", { action: "open" })
    for (let i = 0; i < MAX_REMOVED + 5; i++) {
      hub.putBlock("fair", "r" + i, "Short lived.")
      const items = [{ id: "r" + i, version: hub.block("fair", "r" + i).version }]
      hub.markRead("fair", { action: "read", items })
      hub.removeBlock("fair", "r" + i)
    }
    // The bound applies when the record is written.
    hub.putBlock("fair", "last", "One more.")
    const items = [{ id: "last", version: hub.block("fair", "last").version }]
    hub.markRead("fair", { action: "read", items })
    expect(entries(hub).filter((e) => e.kind === "removed")).toHaveLength(MAX_REMOVED)
  })
})
