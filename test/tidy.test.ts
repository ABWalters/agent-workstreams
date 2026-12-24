import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type SessionStatus, type Settings, UNTIL_REPLY } from "@status-hub/contract"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
let cleanup: () => void = () => {}
afterEach(() => cleanup())

// A hub on a clock the test moves. `restart` is a new hub over the same files.
function tidyHub(settings: Partial<Settings> = {}) {
  const root = mkdtempSync(join(tmpdir(), "status-hub-tidy-"))
  let clock = Date.parse("2026-12-22T09:00:00Z")
  const woken: string[] = []
  const session = { status: "online" as SessionStatus, during: () => {} }
  const make = () =>
    new Hub(
      new Store(root),
      async (_session, text) => {
        woken.push(text)
        return { delivered: true }
      },
      {
        holdMs: 0,
        now: () => new Date(clock),
        chosen: () => settings,
        probe: async () => {
          session.during()
          return { title: "", directory: "", status: session.status }
        },
      },
    )
  let hub = make()
  cleanup = () => rmSync(root, { recursive: true, force: true })
  const create = (id: string) => hub.create({ title: id, id, owner: "main", createdBy: "main" })
  // Moves the clock and tidies once, as the minute tick does.
  const after = async (ms: number) => {
    clock += ms
    await hub.tidy.run()
  }
  return {
    get hub() {
      return hub
    },
    restart: () => {
      hub = make()
    },
    create,
    after,
    woken,
    session,
    settings,
    archived: (id: string) => hub.get(id).archived,
    now: () => new Date(clock),
  }
}

const ask = `<Ask question="Which?"><Option id="a">A</Option><Option id="b">B</Option></Ask>`

describe("finished workstreams", () => {
  test("is archived on leaving once read, and Undo keeps it until the agent writes", async () => {
    const t = tidyHub()
    t.create("done")
    t.hub.finish("done", "Shipped")
    expect(t.hub.tidy.leave("done")).toBe(false)
    t.hub.markRead("done", { action: "open" })
    expect(t.hub.tidy.leave("done")).toBe(true)
    expect(t.archived("done")).toMatchObject({ by: "hub", reason: "finished" })

    t.hub.shelf.act("done", "undo")
    expect(t.archived("done")).toBeUndefined()
    expect(t.hub.tidy.leave("done")).toBe(false)
    await t.after(30 * DAY)
    expect(t.archived("done")).toBeUndefined()

    t.hub.finish("done", "Shipped again")
    await t.after(8 * DAY)
    expect(t.archived("done")).toBeDefined()
  })

  test("never read is archived after 7 days, unless it asks something or the rule is off", async () => {
    const t = tidyHub()
    t.create("done")
    t.create("asks")
    t.hub.finish("done")
    t.hub.putBlock("asks", "q", ask)
    t.hub.finish("asks")
    await t.after(6 * DAY)
    expect(t.archived("done")).toBeUndefined()
    await t.after(2 * DAY)
    expect(t.archived("done")).toBeDefined()
    expect(t.archived("asks")).toBeUndefined()

    t.settings.tidyUnreadDays = 0
    t.create("other")
    t.hub.finish("other")
    await t.after(60 * DAY)
    expect(t.archived("other")).toBeUndefined()
  })
})

describe("quiet agents", () => {
  test("is nudged twice, then archived a day later, and comes back when the agent writes", async () => {
    const t = tidyHub()
    t.create("bill")
    await t.after(3 * HOUR)
    expect(t.woken).toHaveLength(0)
    await t.after(HOUR)
    expect(t.woken).toHaveLength(1)
    await t.after(3 * HOUR)
    expect(t.woken).toHaveLength(1)
    t.restart()
    await t.after(HOUR)
    expect(t.woken).toHaveLength(2)
    await t.after(23 * HOUR)
    expect(t.archived("bill")).toBeUndefined()
    await t.after(HOUR)
    expect(t.woken).toHaveLength(2)
    expect(t.archived("bill")).toMatchObject({ reason: "agent stopped responding" })

    t.hub.notify("bill", "Back")
    expect(t.archived("bill")).toBeUndefined()
  })

  test("never touches one that waits on the user", async () => {
    const t = tidyHub()
    t.create("asks")
    t.hub.putBlock("asks", "q", ask)
    t.session.status = "gone"
    await t.after(10 * DAY)
    expect(t.woken).toHaveLength(0)
    expect(t.archived("asks")).toBeUndefined()
  })

  test("is archived without a nudge when its session is gone", async () => {
    const t = tidyHub()
    t.create("bill")
    t.session.status = "gone"
    await t.after(HOUR)
    expect(t.woken).toHaveLength(0)
    expect(t.archived("bill")).toMatchObject({ reason: "agent stopped responding" })
  })

  test("is left alone when it starts asking while its session is being checked", async () => {
    const t = tidyHub()
    t.create("bill")
    t.session.status = "gone"
    t.session.during = () => t.hub.putBlock("bill", "q", ask)
    await t.after(HOUR)
    expect(t.archived("bill")).toBeUndefined()
  })

  test("is not nudged during a pause", async () => {
    const t = tidyHub()
    t.create("bill")
    t.settings.pauseUntil = "2026-12-22T20:00:00Z"
    await t.after(5 * HOUR)
    expect(t.woken).toHaveLength(0)
    await t.after(7 * HOUR)
    expect(t.woken).toHaveLength(1)
  })

  test("an old backlog is nudged one at a time, once each, then archived", async () => {
    const t = tidyHub()
    for (const id of ["one", "two", "three"]) t.create(id)
    await t.after(10 * DAY)
    expect(t.woken).toHaveLength(1)
    await t.after(MIN)
    expect(t.woken).toHaveLength(1)
    await t.after(5 * MIN)
    await t.after(5 * MIN)
    expect(t.woken).toHaveLength(3)
    await t.after(2 * DAY)
    expect(t.woken).toHaveLength(3)
    for (const id of ["one", "two", "three"]) expect(t.archived(id)).toBeDefined()
  })
})

describe("snoozed workstreams", () => {
  test("are never nudged, archived or nudged by hand while snoozed", async () => {
    const t = tidyHub()
    t.create("timed")
    t.create("reply")
    t.hub.shelf.act("timed", "snooze", new Date(t.now().getTime() + 30 * DAY).toISOString())
    t.hub.shelf.act("reply", "snooze", UNTIL_REPLY)
    t.session.status = "gone"
    await t.after(10 * DAY)
    expect(t.woken).toHaveLength(0)
    for (const id of ["timed", "reply"]) {
      expect(t.archived(id)).toBeUndefined()
      await expect(t.hub.nudge(id)).rejects.toThrow()
    }
    expect(t.woken).toHaveLength(0)
  })

  test("after its time passes, no nudge until a full quiet period", async () => {
    const t = tidyHub()
    t.create("bill")
    t.hub.shelf.act("bill", "snooze", new Date(t.now().getTime() + 2 * HOUR).toISOString())
    await t.after(2 * HOUR)
    t.hub.shelf.start()
    expect(t.hub.get("bill").snoozed).toBeUndefined()
    await t.after(3 * HOUR)
    expect(t.woken).toHaveLength(0)
    await t.after(HOUR)
    expect(t.woken).toHaveLength(1)
  })

  test("after the user ends it by hand, no nudge until a full quiet period", async () => {
    const t = tidyHub()
    t.create("bill")
    t.hub.shelf.act("bill", "snooze", new Date(t.now().getTime() + 2 * DAY).toISOString())
    await t.after(DAY)
    t.hub.shelf.act("bill", "end")
    expect(t.hub.get("bill").snoozed).toBeUndefined()
    expect(t.hub.get("bill").back).toBeUndefined()
    await t.after(3 * HOUR)
    expect(t.woken).toHaveLength(0)
    await t.after(HOUR)
    expect(t.woken).toHaveLength(1)
  })

  test("Undo of ending it by hand puts the snooze back", async () => {
    const t = tidyHub()
    t.create("bill")
    t.hub.shelf.act("bill", "snooze", new Date(t.now().getTime() + 2 * DAY).toISOString())
    t.hub.shelf.act("bill", "end")
    t.hub.shelf.act("bill", "undo")
    expect(t.hub.get("bill").snoozed).toBeDefined()
    await t.after(5 * DAY)
    expect(t.woken).toHaveLength(0)
  })
})
