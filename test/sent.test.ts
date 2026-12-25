import { afterEach, describe, expect, test } from "bun:test"
import type { Batch } from "@threadwrangler/contract"
import { sentPhase, sentSummary } from "@threadwrangler/contract"
import { Hub } from "../src/hub/hub.ts"
import type { WakeResult } from "../src/hub/wake.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

// A hub whose wake answers from `results` in turn (the last answer repeats), so a test can fail a
// wake and then let the retry succeed. `during` runs inside the wake, as an agent write would.
function hubWith(results: WakeResult[], during?: () => void) {
  const fixture = tempHub({ delivered: true }, 0)
  cleanup = fixture.cleanup
  let call = 0
  const wake = async (): Promise<WakeResult> => {
    during?.()
    const result = results[Math.min(call, results.length - 1)] ?? { delivered: true }
    call++
    return result
  }
  const store = new Store(fixture.root)
  const hub = new Hub(store, wake, { holdMs: 0 })
  return { hub, root: fixture.root, store }
}

describe("the Sent card: a send stays until the agent writes", () => {
  test("a held send is in the hold phase, and Undo removes it", () => {
    const fixture = tempHub({ delivered: true }, 60_000)
    cleanup = fixture.cleanup
    const { hub } = fixture
    hub.create({ title: "Hold", owner: "ses_owner" })
    hub.putBlock("hold", "decision", ask)
    const batch = submitSeen(hub, "hold", [{ kind: "answer", block: "decision", choice: ["b"] }])

    const sends = hub.view("hold").sends
    expect(sends).toMatchObject([{ id: batch.id, state: "held", holdUntil: batch.holdUntil }])
    expect(sentPhase(sends)).toBe("hold")

    hub.undoBatch(batch.id)
    expect(sentPhase(hub.view("hold").sends)).toBeNull()
  })

  test("a sent send waits until the agent's first write, then becomes the receipt", async () => {
    const { hub } = hubWith([{ delivered: true }])
    hub.create({ title: "Wait", owner: "ses_owner" })
    hub.putBlock("wait", "decision", ask)
    const batch = submitSeen(hub, "wait", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()

    const waiting = hub.view("wait").sends
    expect(waiting).toMatchObject([{ id: batch.id, state: "sent", ackedAt: null }])
    expect(sentPhase(waiting)).toBe("waiting")

    // A user's own second send is not an agent write: both sends stay on the card.
    submitSeen(hub, "wait", [{ kind: "reply", text: "Also this" }])
    await hub.flushHeld()
    expect(hub.view("wait").sends).toHaveLength(2)
    expect(sentPhase(hub.view("wait").sends)).toBe("waiting")

    hub.putBlock("wait", "merged", "Merged design.")
    const after = hub.view("wait").sends
    expect(sentPhase(after)).toBe("receipt")
    expect(after.every((s) => s.ackedAt !== null)).toBe(true)
    expect(after).toHaveLength(1)
  })

  test("the first agent write acknowledges every send so far, and the receipt keeps only the newest", async () => {
    const { hub } = hubWith([{ delivered: true }])
    hub.create({ title: "Twice", owner: "ses_owner" })
    hub.putBlock("twice", "decision", ask)
    submitSeen(hub, "twice", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()
    submitSeen(hub, "twice", [{ kind: "reply", text: "second" }])
    await hub.flushHeld()

    expect(hub.view("twice").sends).toHaveLength(2)
    hub.setState("twice", "active", "Still going")
    const sends = hub.view("twice").sends
    expect(sends).toHaveLength(1)
    expect(sends[0]?.items.map((i) => i.kind)).toEqual(["reply"])
    expect(sentPhase(sends)).toBe("receipt")
  })

  test("the acknowledgement survives a restart of the hub", async () => {
    const { hub, root } = hubWith([{ delivered: true }])
    hub.create({ title: "Restart", owner: "ses_owner" })
    hub.putBlock("restart", "decision", ask)
    submitSeen(hub, "restart", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()
    hub.finish("restart", "Done.")

    const restarted = new Hub(new Store(root), async () => ({ delivered: true }), { holdMs: 0 })
    expect(sentPhase(restarted.view("restart").sends)).toBe("receipt")
  })

  test("a write while the wake is in flight acknowledges the send", async () => {
    let hub: Hub | undefined
    const fixture = hubWith([{ delivered: true }], () => hub?.notify("during", "Reading it now."))
    hub = fixture.hub
    hub.create({ title: "During", owner: "ses_owner" })
    hub.putBlock("during", "decision", ask)
    submitSeen(hub, "during", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()

    expect(sentPhase(hub.view("during").sends)).toBe("receipt")
  })
})

describe("the Sent card: a send the agent could not be woken for", () => {
  test("it is in the failed phase with its items kept, and retry sends it again", async () => {
    const { hub } = hubWith([{ delivered: false, reason: "no session" }, { delivered: true }])
    hub.create({ title: "Retry", owner: "ses_owner" })
    hub.putBlock("retry", "decision", ask)
    const batch = submitSeen(hub, "retry", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()

    const failed = hub.view("retry").sends
    expect(failed).toMatchObject([{ id: batch.id, state: "undelivered" }])
    expect(failed[0]?.items).toHaveLength(1)
    expect(sentPhase(failed)).toBe("failed")

    hub.retry(batch.id)
    await hub.flushHeld()
    expect(hub.getBatch(batch.id)?.state).toBe("sent")
    expect(sentPhase(hub.view("retry").sends)).toBe("waiting")
  })

  test("retry resolves once delivery was tried, so the next read shows how it went", async () => {
    const { hub } = hubWith([{ delivered: false, reason: "no session" }])
    hub.create({ title: "Again", owner: "ses_owner" })
    hub.putBlock("again", "decision", ask)
    const batch = submitSeen(hub, "again", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()

    await hub.retry(batch.id)
    expect(hub.view("again").sends).toMatchObject([{ state: "undelivered" }])
  })

  test("retry refuses a batch still in its hold", () => {
    const fixture = tempHub({ delivered: true }, 60_000)
    cleanup = fixture.cleanup
    fixture.hub.create({ title: "Refuse", owner: "ses_owner" })
    fixture.hub.putBlock("refuse", "decision", ask)
    const batch = submitSeen(fixture.hub, "refuse", [
      { kind: "answer", block: "decision", choice: ["a"] },
    ])
    expect(() => fixture.hub.retry(batch.id)).toThrow("only an undelivered batch can be retried")
  })

  test("retry on a batch already sent is a no-op: no second wake", async () => {
    let wakes = 0
    const { hub } = hubWith([{ delivered: true }], () => wakes++)
    hub.create({ title: "Sent again", owner: "ses_owner" })
    hub.putBlock("sent-again", "decision", ask)
    const batch = submitSeen(hub, "sent-again", [
      { kind: "answer", block: "decision", choice: ["a"] },
    ])
    await hub.flushHeld()

    hub.retry(batch.id)
    hub.retry(batch.id)
    await hub.flushHeld()
    expect(hub.getBatch(batch.id)?.state).toBe("sent")
    expect(wakes).toBe(1)
  })
})

describe("the Sent card on Home", () => {
  test("Home carries the pending sends' count and phase, and none once the agent has written", async () => {
    const { hub } = hubWith([{ delivered: true }])
    hub.create({ title: "Home line", owner: "ses_owner" })
    hub.putBlock("home-line", "decision", ask)
    submitSeen(hub, "home-line", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()

    expect(hub.list()[0]?.sent).toMatchObject({ phase: "waiting", items: 1 })
    expect(sentSummary(hub.view("home-line").sends)).toMatchObject({ phase: "waiting", items: 1 })

    hub.putBlock("home-line", "merged", "Merged.")
    expect(hub.list()[0]?.sent).toBeNull()
  })
})

describe("the Sent card: sends stored before acknowledgements existed", () => {
  // A send whose ackedAt was never written: the state a sent batch had before the field existed.
  async function legacySend(withLaterWrite: boolean) {
    const fixture = tempHub({ delivered: true }, 0)
    cleanup = fixture.cleanup
    const store = new Store(fixture.root)
    const hub = new Hub(store, async () => ({ delivered: true }), { holdMs: 0 })
    hub.create({ title: "Legacy", owner: "ses_owner" })
    hub.putBlock("legacy", "decision", ask)
    const batch = submitSeen(hub, "legacy", [{ kind: "answer", block: "decision", choice: ["a"] }])
    await hub.flushHeld()
    if (withLaterWrite) hub.notify("legacy", "Agent note after the send.")
    const stored = store.readBatches("legacy").find((b) => b.id === batch.id) as Batch
    const { ackedAt: _dropped, ...withoutAck } = stored
    store.writeBatch(withoutAck as Batch)
    return { store, batch }
  }

  test("a sent batch with an agent write after it is acknowledged on start", async () => {
    const { store, batch } = await legacySend(true)
    const restarted = new Hub(store, async () => ({ delivered: true }), { holdMs: 0 })
    await restarted.flushHeld()
    expect(restarted.getBatch(batch.id)?.ackedAt).toBeDefined()
    expect(sentPhase(restarted.view("legacy").sends)).toBe("receipt")
  })

  test("a sent batch with no agent write after it stays waiting", async () => {
    const { store, batch } = await legacySend(false)
    const restarted = new Hub(store, async () => ({ delivered: true }), { holdMs: 0 })
    await restarted.flushHeld()
    expect(restarted.getBatch(batch.id)?.ackedAt).toBeUndefined()
    expect(sentPhase(restarted.view("legacy").sends)).toBe("waiting")
  })
})
