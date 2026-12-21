import { afterEach, describe, expect, test } from "bun:test"
import { HubError } from "../src/hub/errors.ts"
import type { Change } from "../src/hub/hub.ts"
import { newBatchId } from "../src/shared/batch-id.ts"
import { tempHub } from "./support.ts"

// A viewer that loses the answer to a POST sends the same batch again. These tests replay the
// calls a viewer makes after a lost response and check that the hub stores one batch.

let cleanup: () => void = () => {}
afterEach(() => cleanup())

function workstream(holdMs = 60_000) {
  const fixture = tempHub({ delivered: true }, holdMs)
  cleanup = fixture.cleanup
  fixture.hub.create({ title: "Replay", owner: "ses_owner" })
  return fixture
}

const reply = (text: string) => [{ kind: "reply" as const, text }]

// The status code the hub would answer with, or undefined when the call succeeds.
function refusal(call: () => unknown): number | undefined {
  try {
    call()
    return undefined
  } catch (error) {
    return error instanceof HubError ? error.status : undefined
  }
}

describe("a batch POST that is repeated", () => {
  test("the same id and items return the stored batch and store its items once", async () => {
    const { hub, woken } = workstream()
    const id = newBatchId()
    const first = hub.submitBatch("replay", reply("one"), id)
    const again = hub.submitBatch("replay", reply("one"), id)

    expect(again.id).toBe(id)
    expect(again.holdUntil).toBe(first.holdUntil)
    await hub.flushHeld()
    expect(hub.responses({ workstream: "replay" }).responses).toHaveLength(1)
    expect(woken).toHaveLength(1)
  })

  test("a repeat after the wake returns the sent batch and wakes nothing more", async () => {
    const { hub, woken } = workstream(0)
    const id = newBatchId()
    hub.submitBatch("replay", reply("sent"), id)
    await hub.flushHeld()

    const again = hub.submitBatch("replay", reply("sent"), id)
    await hub.flushHeld()
    expect(again.id).toBe(id)
    expect(hub.getBatch(id)?.state).toBe("sent")
    expect(woken).toHaveLength(1)
  })

  test("the same id with other items is a conflict and stores nothing new", async () => {
    const { hub } = workstream()
    const id = newBatchId()
    hub.submitBatch("replay", reply("one"), id)

    expect(refusal(() => hub.submitBatch("replay", reply("two"), id))).toBe(409)
    await hub.flushHeld()
    expect(hub.responses({ workstream: "replay" }).responses).toHaveLength(1)
  })

  test("an id already used in another workstream is a conflict", () => {
    const { hub } = workstream()
    hub.create({ title: "Other", owner: "ses_owner" })
    const id = newBatchId()
    hub.submitBatch("replay", reply("one"), id)

    expect(refusal(() => hub.submitBatch("other", reply("one"), id))).toBe(409)
  })

  test("a repeat of an undone batch is a conflict, not a new batch", () => {
    const { hub } = workstream()
    const id = newBatchId()
    hub.submitBatch("replay", reply("one"), id)
    hub.undoBatch(id)

    expect(refusal(() => hub.submitBatch("replay", reply("one"), id))).toBe(409)
    expect(hub.responses({ workstream: "replay" }).responses).toHaveLength(0)
  })

  test("a malformed id is refused", () => {
    const { hub } = workstream()
    expect(refusal(() => hub.submitBatch("replay", reply("x"), "not-a-ulid"))).toBe(400)
  })

  test("a viewer that sends no id still gets a batch of its own each time", async () => {
    const { hub } = workstream()
    const first = hub.submitBatch("replay", reply("a"))
    const second = hub.submitBatch("replay", reply("a"))

    expect(first.id).not.toBe(second.id)
    await hub.flushHeld()
    expect(hub.responses({ workstream: "replay" }).responses).toHaveLength(2)
  })
})

describe("undo and retry that are repeated", () => {
  test("undoing twice is the same result as undoing once", () => {
    const { hub } = workstream()
    const batch = hub.submitBatch("replay", reply("undo me"))
    hub.undoBatch(batch.id)

    expect(() => hub.undoBatch(batch.id)).not.toThrow()
    expect(hub.getBatch(batch.id)?.state).toBe("undone")
    expect(hub.responses({ workstream: "replay" }).responses).toHaveLength(0)
  })

  test("undoing a batch that was sent is still a conflict", async () => {
    const { hub } = workstream(0)
    const batch = hub.submitBatch("replay", reply("sent"))
    await hub.flushHeld()

    expect(refusal(() => hub.undoBatch(batch.id))).toBe(409)
  })

  test("retrying a sent batch twice wakes nothing more", async () => {
    const { hub, woken } = workstream(0)
    const batch = hub.submitBatch("replay", reply("sent"))
    await hub.flushHeld()
    expect(woken).toHaveLength(1)

    hub.retry(batch.id)
    hub.retry(batch.id)
    await hub.flushHeld()
    expect(hub.getBatch(batch.id)?.state).toBe("sent")
    expect(woken).toHaveLength(1)
  })
})

describe("what a change says about Home", () => {
  test("a page write that changes nothing is not a Home change", () => {
    const { hub } = workstream()
    hub.putBlock("replay", "note", "Some text")
    const changes: Change[] = []
    hub.subscribe((change) => changes.push(change))

    hub.putBlock("replay", "note", "Some text")
    hub.setState("replay", "waiting")
    hub.putBlock("replay", "note", "New text")

    expect(changes.map((c) => c.home)).toEqual([false, true, true])
  })
})
