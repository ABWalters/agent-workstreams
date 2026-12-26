import { afterEach, describe, expect, test } from "bun:test"
import { BatchError } from "@threadwrangler/rules"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

describe("hub: threads, blocks and responses", () => {
  test("an answer is recorded and wakes the owning session with its text", async () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub, woken } = fixture
    hub.create({ title: "Lint rollout", owner: "ses_owner" })
    hub.putBlock("lint-rollout", "decision", ask)

    const batch = submitSeen(hub, "lint-rollout", [
      { kind: "answer", block: "decision", choice: ["b"] },
    ])
    await hub.flushHeld()

    expect(woken).toHaveLength(1)
    expect(woken[0]?.session).toBe("ses_owner")
    expect(woken[0]?.text).toContain('Answer to "Which path?"')
    expect(hub.responses({ thread: "lint-rollout" }).responses).toMatchObject([
      { batch: batch.id, kind: "answer", block: "decision", choice: ["b"] },
    ])
    expect(hub.getBatch(batch.id)).toMatchObject({ state: "sent", wake: { delivered: true } })
  })

  test("a batch is kept even when the session cannot be woken", async () => {
    const fixture = tempHub({ delivered: false, reason: "no healthy local OpenCode server" })
    cleanup = fixture.cleanup
    fixture.hub.create({ title: "Offline", owner: "ses_owner" })
    fixture.hub.putBlock("offline", "decision", ask)

    const batch = submitSeen(fixture.hub, "offline", [
      { kind: "answer", block: "decision", choice: ["a"] },
    ])
    await fixture.hub.flushHeld()

    expect(fixture.hub.getBatch(batch.id)?.wake).toEqual({
      delivered: false,
      reason: "no healthy local OpenCode server",
    })
    expect(fixture.hub.responses({ thread: "offline" }).responses).toHaveLength(1)
  })

  test("get_responses returns only what is newer than the cursor", async () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub } = fixture
    hub.create({ title: "Cursor", owner: null })
    hub.putBlock("cursor", "x", "Some text.")
    submitSeen(hub, "cursor", [{ kind: "comment", block: "x", text: "one" }])
    await hub.flushHeld()
    const first = hub.responses({ thread: "cursor" }).responses[0]
    submitSeen(hub, "cursor", [{ kind: "reply", text: "two" }])
    await hub.flushHeld()
    const second = hub.responses({ thread: "cursor" }).responses[1]

    const later = hub.responses({ thread: "cursor", since: first?.id })
    expect(later.responses.map((r) => r.id)).toEqual([second?.id])
    expect(later.cursor).toBe(second?.id)
  })

  test("a block edit keeps the other blocks and their order; a bad block is rejected", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub } = fixture
    hub.create({ title: "Order", owner: null })
    hub.putBlock("order", "progress", "Working.")
    hub.putBlock("order", "decision", ask)
    hub.putBlock("order", "progress", "Still working.")
    hub.moveBlock("order", "decision", null)

    expect(hub.getPage("order").blocks.map((b) => b.id)).toEqual(["decision", "progress"])
    expect(() => hub.putBlock("order", "bad", "import x from 'y'")).toThrow(/block "bad" line 1/)
    expect(hub.getPage("order").blocks.map((b) => b.id)).toEqual(["decision", "progress"])
  })

  test("finish_thread renders the Finished block at the end and sets the state", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub } = fixture
    hub.create({ title: "Done soon", owner: null })
    hub.putBlock("done-soon", "progress", "Half way.")
    const finished = hub.finish("done-soon", "Shipped")

    expect(finished.state).toBe("finished")
    expect(hub.getPage("done-soon").blocks.map((b) => b.id)).toEqual(["progress", "finished"])
    expect(hub.list()[0]?.needsYou).toBe(0)
  })

  test("an ActionRequired is marked done, and an Ask rejects done", async () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub } = fixture
    hub.create({ title: "Manual step", owner: null })
    hub.putBlock(
      "manual-step",
      "step",
      `<ActionRequired label="I did it">Run the migration.</ActionRequired>`,
    )
    hub.putBlock("manual-step", "decision", ask)

    expect(() => submitSeen(hub, "manual-step", [{ kind: "done", block: "step" }])).not.toThrow()
    expect(() => submitSeen(hub, "manual-step", [{ kind: "done", block: "decision" }])).toThrow(
      BatchError,
    )
    expect(() =>
      submitSeen(hub, "manual-step", [{ kind: "answer", block: "decision", choice: ["z"] }]),
    ).toThrow(/not an option/)
  })
})

describe("hub: progress notes", () => {
  test("Home shows the newest note and the page feed lists notes newest first", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub } = fixture
    hub.create({ title: "Feed", owner: null })
    hub.notify("feed", "first step")
    hub.notify("feed", "second step")

    expect(hub.list()[0]?.latestNote?.text).toBe("second step")
    expect(hub.view("feed").notes.map((n) => n.text)).toEqual(["second step", "first step"])
  })
})

describe("hub: the summary's time", () => {
  test("new words are stamped; the same summary again is not", async () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    const { hub } = fixture
    const first = hub.create({ title: "Stamps", owner: null, summary: "Started" }).summaryAt
    expect(first).toBeString()
    await Bun.sleep(5)
    expect(hub.setState("stamps", "active", "Started").summaryAt).toBe(first as string)
    expect(hub.rename("stamps", { summary: "Halfway" }).summaryAt).not.toBe(first)
  })
})
