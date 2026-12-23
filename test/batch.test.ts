import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { BatchItem } from "@status-hub/contract"
import { BatchError, HubError } from "@status-hub/rules"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = (q: string) => `<Ask question="${q}">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

// A page with four Asks, one comment target and an ActionRequired, owned by one session.
function page(holdMs?: number) {
  const fixture = tempHub({ delivered: true }, holdMs)
  cleanup = fixture.cleanup
  const { hub } = fixture
  hub.create({ title: "Batch", owner: "ses_owner" })
  for (const n of [1, 2, 3, 4]) hub.putBlock("batch", `q${n}`, ask(`Question ${n}?`))
  hub.putBlock("batch", "note", "Some text to comment on.")
  hub.putBlock("batch", "step", `<ActionRequired label="Done">Run it.</ActionRequired>`)
  return fixture
}

describe("batches: one submission, one wake", () => {
  test("answer, comment and reply land together and wake the session once", async () => {
    const { hub, woken } = page()
    const batch = submitSeen(hub, "batch", [
      { kind: "answer", block: "q1", choice: ["b"] },
      { kind: "comment", block: "note", quote: "Some text", text: "Say more" },
      { kind: "reply", text: "Overall fine" },
    ])
    await hub.flushHeld()

    expect(woken).toHaveLength(1)
    const prompt = woken[0]?.text ?? ""
    expect(prompt).toContain(`batch ${batch.id}`)
    expect(prompt).toContain('Answer to "Question 1?" (block "q1"): Do B')
    expect(prompt).toContain('Comment on block "note" quoting "Some text": Say more')
    expect(prompt).toContain("Reply: Overall fine")
    expect(prompt).toContain('get_page("batch")')

    const stored = hub.responses({ workstream: "batch" }).responses
    expect(stored.map((r) => r.kind)).toEqual(["answer", "comment", "reply"])
    expect(stored.every((r) => r.batch === batch.id)).toBe(true)
    expect(hub.view("batch").blocks.find((b) => b.id === "q1")?.answered).toBe(true)
  })

  test("one bad item rejects the whole batch and names its index; nothing is stored", () => {
    const { hub, woken } = page()
    let caught: unknown
    try {
      submitSeen(hub, "batch", [
        { kind: "answer", block: "q1", choice: ["a"] },
        { kind: "answer", block: "q2", choice: ["zzz"] },
        { kind: "comment", block: "missing", text: "hi" },
      ])
    } catch (error) {
      caught = error
    }

    expect(caught).toBeInstanceOf(BatchError)
    expect((caught as BatchError).items.map((i) => i.index)).toEqual([1, 2])
    expect((caught as BatchError).items[0]?.error).toContain('"zzz" is not an option')
    expect((caught as BatchError).items[1]?.error).toContain('no block "missing"')
    expect((caught as BatchError).message).toContain("item 2:")
    expect(hub.responses({ workstream: "batch" }).responses).toHaveLength(0)
    expect(hub.list()[0]?.needsYou).toBe(5)
    expect(woken).toHaveLength(0)
  })

  test("an Ask answered earlier in the same batch, or already answered, is rejected", () => {
    const { hub } = page()
    submitSeen(hub, "batch", [{ kind: "answer", block: "q1", choice: ["a"] }])

    expect(() =>
      submitSeen(hub, "batch", [{ kind: "answer", block: "q1", choice: ["b"] }]),
    ).toThrow(BatchError)
    expect(() =>
      submitSeen(hub, "batch", [
        { kind: "answer", block: "q2", choice: ["a"] },
        { kind: "answer", block: "q2", choice: ["b"] },
      ]),
    ).toThrow(BatchError)
  })

  test("an empty or malformed batch is rejected", () => {
    const { hub } = page()
    expect(() => submitSeen(hub, "batch", [])).toThrow(BatchError)
    expect(() => submitSeen(hub, "batch", "nope")).toThrow(BatchError)
    expect(() => submitSeen(hub, "batch", [{ kind: "reply" } as unknown as BatchItem])).toThrow(
      /needs text|reply/,
    )
  })
})

describe("batches: undo inside the hold", () => {
  test("undoing a held batch removes its items and sends no wake", async () => {
    const { hub, woken } = page(60_000)
    const batch = submitSeen(hub, "batch", [{ kind: "answer", block: "q3", choice: ["a"] }])

    hub.undoBatch(batch.id)
    await hub.flushHeld()

    expect(woken).toHaveLength(0)
    expect(hub.responses({ workstream: "batch" }).responses).toHaveLength(0)
    expect(hub.getBatch(batch.id)?.state).toBe("undone")
  })

  test("undoing after the batch was sent is a conflict", async () => {
    const { hub } = page(0)
    const batch = submitSeen(hub, "batch", [{ kind: "reply", text: "sent" }])
    await hub.flushHeld()

    expect(() => hub.undoBatch(batch.id)).toThrow(HubError)
    try {
      hub.undoBatch(batch.id)
    } catch (error) {
      expect((error as HubError).status).toBe(409)
    }
    expect(hub.responses({ workstream: "batch" }).responses).toHaveLength(1)
  })

  test("the change feed reports landed, undone and sent batches", async () => {
    const { hub } = page(60_000)
    const seen: string[] = []
    hub.subscribe((change) => change.batch && seen.push(change.batch.state))
    const batch = submitSeen(hub, "batch", [{ kind: "reply", text: "one" }])
    hub.undoBatch(batch.id)
    submitSeen(hub, "batch", [{ kind: "reply", text: "two" }])
    await hub.flushHeld()

    expect(seen).toEqual(["landed", "undone", "landed", "sent"])
  })
})

describe("batches: restart", () => {
  test("a batch held across a restart is sent when the server starts again", async () => {
    const first = page(60_000)
    const batch = first.hub.submitBatch("batch", [{ kind: "reply", text: "before restart" }])

    // A new process over the same root: the hold timer died with the old one.
    const woken: string[] = []
    const restarted = new Hub(new Store(first.root), async (_session, text) => {
      woken.push(text)
      return { delivered: true }
    })
    await restarted.flushHeld()

    expect(woken).toHaveLength(1)
    expect(woken[0]).toContain("before restart")
    expect(restarted.getBatch(batch.id)?.state).toBe("sent")
  })
})

// One block with three related questions: they stack, and each is answered on its own.
const group = `<Asks title="Design">
<Ask id="home" question="Where does it live?">
  <Option id="a">Home</Option>
  <Option id="b">Page</Option>
</Ask>
<Ask id="undo" question="Undo for how long?">
  <Option id="a">Hold</Option>
  <Option id="b">Forever</Option>
</Ask>
<Ask id="mark" question="Mark done?">
  <Option id="a">Yes</Option>
  <Option id="b">No</Option>
</Ask>
</Asks>`

describe("grouped asks", () => {
  test("two answers to one group land together and wake the session once", async () => {
    const { hub, woken } = page()
    hub.putBlock("batch", "design", group)
    submitSeen(hub, "batch", [
      { kind: "answer", block: "design", question: "home", choice: ["a"] },
      { kind: "answer", block: "design", question: "undo", choice: ["b"] },
    ])
    await hub.flushHeld()

    expect(woken).toHaveLength(1)
    const prompt = woken[0]?.text ?? ""
    expect(prompt).toContain(
      'Answer to "Where does it live?" (block "design", question "home"): Home',
    )
    expect(prompt).toContain('question "undo"): Forever')
    const block = hub.block("batch", "design")
    expect(block.questions?.map((q) => q.answered)).toEqual([true, true, false])
    expect(block.answered).toBe(false)
  })

  test("a question id the group does not declare, or none at all, is rejected", () => {
    const { hub } = page()
    hub.putBlock("batch", "design", group)
    expect(() =>
      submitSeen(hub, "batch", [
        { kind: "answer", block: "design", question: "nope", choice: ["a"] },
      ]),
    ).toThrow(/no question "nope" in block "design"/)
    expect(() =>
      submitSeen(hub, "batch", [{ kind: "answer", block: "design", choice: ["a"] }]),
    ).toThrow(/several questions/)
    expect(hub.responses({ workstream: "batch" }).responses).toHaveLength(0)
  })

  test("needs you counts each unanswered question of a group", () => {
    const { hub } = page()
    hub.putBlock("batch", "design", group)
    const needsYou = () => hub.list().find((e) => e.workstream.id === "batch")?.needsYou
    expect(needsYou()).toBe(8)
    submitSeen(hub, "batch", [
      { kind: "answer", block: "design", question: "home", choice: ["a"] },
      { kind: "answer", block: "design", question: "mark", choice: ["b"] },
    ])
    // With the agent from the moment it is sent; an Undo gives the turn back.
    expect(needsYou()).toBe(0)
  })
})

test("an Undo tapped as the ring ends still counts: the hub holds a little longer", async () => {
  const clock = { at: Date.parse("2026-12-01T10:00:00Z") }
  const hub = new Hub(
    new Store(mkdtempSync(join(tmpdir(), "grace-"))),
    async () => ({
      delivered: true,
    }),
    { holdMs: 5000, graceMs: 1000, now: () => new Date(clock.at) },
  )
  hub.create({ title: "Grace", id: "grace", owner: "root" })
  const send = () => hub.submitBatch("grace", [{ kind: "reply", text: "hello" }])

  const first = send()
  expect(Date.parse(first.holdUntil) - clock.at).toBeCloseTo(5000, -1)
  clock.at += 5500
  expect(hub.responses({ workstream: "grace" }).responses).toHaveLength(0)
  hub.undoBatch(first.id)

  const second = send()
  clock.at += 6000
  expect(() => hub.undoBatch(second.id)).toThrow(/already sent/)
  expect(hub.responses({ workstream: "grace" }).responses).toHaveLength(1)
})
