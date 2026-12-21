import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import type { WakeResult, Waker } from "../src/hub/wake.ts"
import { newBatchId } from "../src/shared/batch-id.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen } from "./support.ts"

const MIN = 60_000
let cleanup: () => void = () => {}
afterEach(() => cleanup())

// A hub on a clock the test moves. `result` is what the waker answers.
function nudgeHub(options: { wakeFallback?: boolean; result?: WakeResult } = {}) {
  const root = mkdtempSync(join(tmpdir(), "status-hub-nudge-"))
  let clock = Date.parse("2026-12-22T09:00:00Z")
  const woken: { session: string; text: string }[] = []
  const state = { result: options.result ?? { delivered: true } }
  const wake: Waker = async (session, text) => {
    woken.push({ session, text })
    return state.result
  }
  const hub = new Hub(new Store(root), wake, {
    holdMs: 0,
    leaseMs: 15 * MIN,
    wakeFallback: options.wakeFallback,
    now: () => new Date(clock),
  })
  cleanup = () => rmSync(root, { recursive: true, force: true })
  hub.create({ title: "Billing sync", id: "bill", owner: "main", createdBy: "main" })
  const advance = (minutes: number) => {
    clock += minutes * MIN
  }
  const entry = () => hub.list().find((e) => e.workstream.id === "bill")
  return { hub, woken, advance, state, entry }
}

const ask = `<Ask question="Which?"><Option id="a">A</Option><Option id="b">B</Option></Ask>`

describe("stale workstreams", () => {
  test("goes stale after 30 quiet minutes and any agent write clears it", () => {
    const { hub, advance, entry } = nudgeHub()
    advance(29)
    expect(entry()?.stale).toBeNull()
    advance(2)
    expect(entry()?.stale).toMatchObject({ minutes: 31 })
    expect(hub.view("bill").stale).toMatchObject({ minutes: 31 })

    hub.notify("bill", "Still on it")
    expect(entry()?.stale).toBeNull()
    advance(31)
    expect(entry()?.stale).not.toBeNull()
    hub.setState("bill", "active", "Working")
    expect(entry()?.stale).toBeNull()
  })

  test("is never stale when finished, blocked, or waiting on the user's answer", () => {
    const { hub, advance, entry } = nudgeHub()
    hub.putBlock("bill", "q", ask)
    advance(120)
    expect(entry()?.turn.turn).toBe("you")
    expect(entry()?.stale).toBeNull()
    hub.setState("bill", "blocked", "Stuck")
    advance(120)
    expect(entry()?.stale).toBeNull()
    hub.finish("bill", "Done")
    advance(120)
    expect(entry()?.stale).toBeNull()
  })

  test("a send with no reply counts from the send, not from the last agent write", async () => {
    const { hub, advance, entry } = nudgeHub()
    hub.putBlock("bill", "q", ask)
    advance(300)
    submitSeen(hub, "bill", [{ kind: "reply", text: "Go on" }])
    await hub.flushHeld()
    expect(entry()?.stale).toBeNull()
    advance(32)
    expect(entry()?.stale).toMatchObject({ minutes: 31 })
    expect(entry()?.sent?.items).toBe(1)
  })
})

describe("nudging", () => {
  test("wakes the owner with a short instruction, and records it without making it a send", async () => {
    const { hub, woken, advance, entry } = nudgeHub()
    advance(150)
    const result = await hub.nudge("bill", newBatchId())

    expect(result).toMatchObject({ state: "delivered", idleMinutes: 150 })
    expect(woken).toHaveLength(1)
    expect(woken[0]?.session).toBe("main")
    const text = woken[0]?.text ?? ""
    expect(text).toContain("Billing sync")
    expect(text).toContain("2 h")
    for (const word of ["finish_workstream", "ActionRequired", "Ask or Decision", "notify"]) {
      expect(text).toContain(word)
    }
    expect(text).toContain("Do not invent work")
    // Not a send: no Sent card, the turn stays as it was, nothing undelivered.
    const view = hub.view("bill")
    expect(view.sends).toEqual([])
    expect(view.undelivered).toEqual([])
    expect(view.nudges).toHaveLength(1)
    expect(entry()?.sent).toBeNull()
    expect(entry()?.nudge?.state).toBe("delivered")
    // Still idle until the agent writes.
    expect(entry()?.stale).not.toBeNull()
  })

  test("routes to the session holding the lease", async () => {
    const { hub, woken, advance } = nudgeHub()
    hub.renewLease("bill", "sub")
    advance(40)
    hub.renewLease("bill", "sub")
    await hub.nudge("bill")
    expect(woken.map((w) => w.session)).toEqual(["sub"])
  })

  test("takes one nudge per 10 minutes, then another", async () => {
    const { hub, woken, advance } = nudgeHub()
    advance(60)
    await hub.nudge("bill")
    advance(9)
    await expect(hub.nudge("bill")).rejects.toMatchObject({ status: 429 })
    advance(2)
    await hub.nudge("bill")
    expect(woken).toHaveLength(2)
    expect(hub.view("bill").nudges).toHaveLength(2)
  })

  test("the same request id nudges once", async () => {
    const { hub, woken, advance } = nudgeHub()
    advance(60)
    const id = newBatchId()
    const first = await hub.nudge("bill", id)
    const again = await hub.nudge("bill", id)
    expect(again).toEqual(first)
    expect(woken).toHaveLength(1)
    await expect(hub.nudge("other", id)).rejects.toMatchObject({ status: 409 })
  })

  test("refuses a workstream the agent just wrote to, and a finished one", async () => {
    const { hub, advance } = nudgeHub()
    advance(10)
    await expect(hub.nudge("bill")).rejects.toMatchObject({ status: 409 })
    hub.finish("bill", "Done")
    advance(60)
    await expect(hub.nudge("bill")).rejects.toMatchObject({ status: 409 })
  })

  test("says when no agent is listening, and lets the user try again at once", async () => {
    const { hub, woken, advance, entry } = nudgeHub({ wakeFallback: false })
    advance(60)
    const first = await hub.nudge("bill")
    expect(first).toMatchObject({ state: "no_listener", retryAt: null })
    expect(woken).toEqual([])
    expect(entry()?.nudge?.state).toBe("no_listener")
    // A failed nudge does not use up the cooldown, and never blocks the next answers.
    expect((await hub.nudge("bill")).state).toBe("no_listener")
  })

  test("says when the session cannot be woken", async () => {
    const { hub, advance, state } = nudgeHub({ result: { delivered: false, reason: "gone" } })
    advance(60)
    expect(await hub.nudge("bill")).toMatchObject({ state: "failed", reason: "gone" })
    state.result = { delivered: true }
    expect((await hub.nudge("bill")).state).toBe("delivered")
  })

  test("a subscribed agent hears it as an answers event of kind nudge, and answers still follow", async () => {
    const { hub, woken, advance } = nudgeHub()
    await hub.listen("sub-1", "bill", "main")
    const first = await hub.answersAfter("bill", "main", null)
    advance(60)
    await hub.nudge("bill")
    const read = await hub.answersAfter("bill", "main", first.cursor)
    expect(woken).toEqual([])
    expect(read.events).toHaveLength(1)
    expect(read.events[0]?.data).toMatchObject({ kind: "nudge", count: 0, workstream: "bill" })
    expect(read.events[0]?.data.text).toContain("Billing sync")

    hub.putBlock("bill", "q", ask)
    submitSeen(hub, "bill", [{ kind: "reply", text: "Hi" }])
    await hub.flushHeld()
    const next = await hub.answersAfter("bill", "main", read.cursor)
    expect(next.events).toHaveLength(1)
    expect(next.events[0]?.data).toMatchObject({ count: 1 })
    expect(next.events[0]?.data.kind).toBeUndefined()
  })

  test("a second nudge while the first is being delivered is refused", async () => {
    const { hub, woken, advance } = nudgeHub()
    advance(60)
    const [a, b] = await Promise.allSettled([
      hub.nudge("bill", newBatchId()),
      hub.nudge("bill", newBatchId()),
    ])
    expect([a.status, b.status].sort()).toEqual(["fulfilled", "rejected"])
    expect(woken).toHaveLength(1)
  })

  test("a nudge cut short by a stop is settled on start and does not block later answers", async () => {
    const { hub, advance } = nudgeHub()
    await hub.listen("sub-1", "bill", "main")
    const first = await hub.answersAfter("bill", "main", null)
    advance(60)
    const id = newBatchId()
    const store = (hub as unknown as { store: Store }).store
    store.writeBatch({
      id,
      workstream: "bill",
      seq: 1,
      at: new Date().toISOString(),
      holdUntil: new Date().toISOString(),
      state: "held",
      items: 0,
      prompt: "nudge",
      wake: null,
      responses: [],
      nudge: { idleMinutes: 60 },
    })
    await hub.flushHeld()
    expect(store.readBatches("bill").find((b) => b.id === id)?.state).toBe("undelivered")
    hub.putBlock("bill", "q", ask)
    submitSeen(hub, "bill", [{ kind: "reply", text: "Hi" }])
    await hub.flushHeld()
    const next = await hub.answersAfter("bill", "main", first.cursor)
    expect(next.events).toHaveLength(1)
  })
})
