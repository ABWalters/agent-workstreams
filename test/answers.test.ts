// Who hears of a batch, and when: hold visibility, routing to one listener, cursors and pickup.
// Runs against the hub with a fake clock, so no timer decides the outcome.
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import type { Waker } from "../src/hub/wake.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen } from "./support.ts"

const HOLD = 5_000
const LEASE = 60_000
const ask = `<Ask question="Which?"><Option id="a">A</Option><Option id="b">B</Option></Ask>`
const comment = { kind: "comment" as const, block: "decide", text: "Why?" }

let cleanup: () => void = () => {}
afterEach(() => cleanup())

function fixture(options: { wakeFallback?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), "status-hub-answers-"))
  cleanup = () => rmSync(root, { recursive: true, force: true })
  let clock = Date.parse("2026-12-21T10:00:00Z")
  const woken: string[] = []
  const wake: Waker = async (session) => {
    woken.push(session)
    return { delivered: true }
  }
  const hub = new Hub(new Store(root), wake, {
    holdMs: HOLD,
    leaseMs: LEASE,
    now: () => new Date(clock),
    ...options,
  })
  hub.create({ title: "Route", id: "route", owner: "owner" })
  hub.putBlock("route", "decide", ask)
  const advance = (ms: number) => {
    clock += ms
  }
  // Submits a batch and lets its hold run out.
  const send = async () => {
    const batch = submitSeen(hub, "route", [comment])
    advance(HOLD + 1)
    await hub.flushHeld()
    return batch
  }
  const read = (session: string, cursor: string | null = "0", opts = {}) =>
    hub.answersAfter("route", session, cursor, opts)
  return { hub, woken, advance, send, read }
}

describe("hold visibility", () => {
  test("a held batch is not visible until its hold passes, and an undone one never is", async () => {
    const { hub, advance, read } = fixture()
    await hub.listen("s1", "route", "owner")
    const undone = submitSeen(hub, "route", [comment])
    expect((await read("owner")).events).toEqual([])
    hub.undoBatch(undone.id)
    advance(HOLD + 1)
    expect((await read("owner")).events).toEqual([])

    submitSeen(hub, "route", [comment])
    expect((await read("owner")).events).toEqual([])
    expect(hub.responses({ workstream: "route" }).responses).toEqual([])
    advance(HOLD + 1)
    const seen = await read("owner")
    expect(seen.events.map((e) => e.data)).toEqual([{ workstream: "route", batch: 2, count: 1 }])
    expect(hub.responses({ workstream: "route" }).responses).toHaveLength(1)
  })
})

describe("routing picks exactly one listener", () => {
  test("the fresh holder wins over the owner, and the owner's subscription does not hear it", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await hub.listen("b", "route", "worker")
    hub.renewLease("route", "worker")
    await send()
    expect((await read("worker")).events).toHaveLength(1)
    expect((await read("owner")).events).toHaveLength(0)
  })

  test("a holder that did not subscribe is not served through the owner's subscription by name", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    hub.renewLease("route", "worker")
    await send()
    // The owner hears it as the owner, the next choice; a session that never subscribed hears nothing.
    expect((await read("owner")).events).toHaveLength(1)
    expect((await read("worker")).events).toHaveLength(0)
  })

  test("an expired lease goes to the owner; with neither, to any listener", async () => {
    const { hub, advance, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await hub.listen("b", "route", "worker")
    hub.renewLease("route", "worker")
    advance(LEASE + 1)
    await send()
    expect((await read("owner")).events).toHaveLength(1)
    expect((await read("worker")).events).toHaveLength(0)

    await hub.unlisten("a")
    await send()
    // They wait again under new numbers, so a subscription that read past 1 and 2 still hears them.
    expect((await read("worker")).events).toHaveLength(2)
  })

  test("a batch rerouted after its listener left is announced to a subscription that read past it", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await hub.listen("b", "route", "other")
    await send()
    const seen = await read("other")
    expect(seen.events).toEqual([])
    await hub.unlisten("a")
    const after = await read("other", seen.cursor)
    expect(after.events).toHaveLength(1)
  })

  test("a peek read leaves the batch unread, so it is still announced and rerouted", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await send()
    hub.responses({ workstream: "route", pickup: false })
    expect((await read("owner")).events).toHaveLength(1)
  })

  test("the choice sticks: a holder that appears later does not take a batch already routed", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await send()
    await hub.listen("b", "route", "worker")
    hub.renewLease("route", "worker")
    expect((await read("worker")).events).toHaveLength(0)
    expect((await read("owner")).events).toHaveLength(1)
  })

  test("with no listener the batch waits, says so, and goes to the next subscriber", async () => {
    const { hub, woken, send, read } = fixture({ wakeFallback: false })
    const batch = await send()
    expect(woken).toEqual([])
    const sends = hub.view("route").sends
    expect(sends.find((s) => s.id === batch.id)).toMatchObject({
      state: "undelivered",
      noListener: true,
    })

    await hub.listen("late", "route", "someone")
    expect(hub.view("route").sends[0]).toMatchObject({ state: "sent", noListener: false })
    expect((await read("someone")).events).toHaveLength(1)
  })

  test("the direct wake is only a fallback for a batch nobody listens for", async () => {
    const { hub, woken, send } = fixture()
    await send()
    expect(woken).toEqual(["owner"])
    await hub.listen("a", "route", "owner")
    await send()
    expect(woken).toEqual(["owner"])
  })
})

describe("cursors and pickup", () => {
  test("a new subscription starts at now; a cursor resumes after the last batch seen", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await send()
    expect((await read("owner", null)).cursor).toBe("0")
    await hub.listen("b", "route", "owner")
    const first = await read("owner", "0")
    expect(first.events.map((e) => e.data.batch)).toEqual([1])
    await send()
    const second = await read("owner", first.cursor)
    expect(second.events.map((e) => e.data.batch)).toEqual([2])
    expect((await read("owner", second.cursor)).events).toEqual([])
  })

  test("a page is limited by maxEvents and says when more wait", async () => {
    const { hub, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await send()
    await send()
    const page = await read("owner", "0", { maxEvents: 1 })
    expect(page).toMatchObject({ cursor: "1", hasMore: true })
    expect((await read("owner", page.cursor)).events.map((e) => e.data.batch)).toEqual([2])
  })

  test("a batch older than maxAgeMs becomes one fresh event that counts them", async () => {
    const { hub, advance, send, read } = fixture()
    await hub.listen("a", "route", "owner")
    await send()
    await send()
    advance(10 * 60_000)
    const { events } = await read("owner", "0", { maxAgeMs: 60_000 })
    expect(events).toHaveLength(1)
    expect(events[0]?.data).toEqual({ workstream: "route", batch: 2, count: 2 })
    const latest = hub.view("route").sends.at(-1)
    expect(events[0]?.timestamp > (latest?.holdUntil ?? latest?.at ?? "")).toBe(true)
  })

  test("get_responses records pickup: the event is not told again, and a batch nobody read goes back", async () => {
    const { hub, send, read } = fixture({ wakeFallback: false })
    await hub.listen("a", "route", "owner")
    await send()
    await send()
    hub.responses({ workstream: "route", since: undefined })
    expect((await read("owner", "0")).events).toEqual([])

    await send()
    await hub.unlisten("a")
    expect(hub.view("route").sends.at(-1)).toMatchObject({ state: "undelivered", noListener: true })
    await hub.listen("b", "route", "other")
    // It waits again under the next batch number.
    expect((await read("other", "0")).events.map((e) => e.data.batch)).toEqual([4])
  })
})
