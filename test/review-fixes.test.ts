import { describe, expect, test } from "bun:test"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { tempHub } from "./support.ts"

// A reviewer found three ways a stale or damaged record could slip through. Each test below pins
// one of them: an answer for a changed Ask, an ActionRequired whose body changed, and a batch
// record from an earlier version.

const ask = (label: string) => `<Ask question="Ship now?">
  <Option id="a">${label}</Option>
  <Option id="b">Wait</Option>
</Ask>`

const action = (body: string) => `<ActionRequired label="Rotate the key">${body}</ActionRequired>`

function blockOf(hub: Hub, ws: string, block: string) {
  const found = hub.view(ws).blocks.find((b) => b.id === block)
  if (!found) throw new Error(`no block ${block}`)
  return found
}

describe("an answer or tick applies only to the version the user saw", () => {
  test("an answer made on an older Ask is refused, and the new wording stays open", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Ship", owner: null })
    hub.putBlock("ship", "decide", ask("Ship it"))
    const seen = blockOf(hub, "ship", "decide").fingerprint

    hub.putBlock("ship", "decide", ask("Ship it today"))
    expect(() =>
      hub.submitBatch("ship", [
        { kind: "answer", block: "decide", choice: ["a"], fingerprint: seen },
      ]),
    ).toThrow(/changed after you answered/)
    expect(blockOf(hub, "ship", "decide").answered).toBe(false)
    fixture.cleanup()
  })

  test("an answer with no version is refused, so every client must send one", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Ship", owner: null })
    hub.putBlock("ship", "decide", ask("Ship it"))
    expect(() =>
      hub.submitBatch("ship", [{ kind: "answer", block: "decide", choice: ["a"] }]),
    ).toThrow(/without the version shown/)
    fixture.cleanup()
  })

  test("an ActionRequired's version covers its body, so a changed body reopens the tick", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Rotate", owner: null })
    hub.putBlock("rotate", "step", action("Old steps"))
    const seen = blockOf(hub, "rotate", "step").fingerprint

    hub.putBlock("rotate", "step", action("New steps"))
    expect(() =>
      hub.submitBatch("rotate", [{ kind: "done", block: "step", fingerprint: seen }]),
    ).toThrow(/changed after you answered/)

    const current = blockOf(hub, "rotate", "step").fingerprint
    expect(current).not.toBe(seen)
    hub.submitBatch("rotate", [{ kind: "done", block: "step", fingerprint: current }])
    expect(blockOf(hub, "rotate", "step").answered).toBe(true)
    fixture.cleanup()
  })
})

describe("damaged records from an earlier version do not stop startup", () => {
  test("a batch record with no responses field starts cleanly and the workstream still lists", async () => {
    const fixture = tempHub()
    const { root } = fixture
    fixture.hub.create({ title: "Legacy", owner: "ses_owner" })
    const batches = join(root, "legacy", "batches")
    mkdirSync(batches, { recursive: true })
    writeFileSync(
      join(batches, "old.json"),
      JSON.stringify({
        id: "old",
        workstream: "legacy",
        state: "sent",
        at: "2026-01-01T00:00:00.000Z",
      }),
    )

    const restarted = new Hub(new Store(root), async () => ({ delivered: true }), {
      holdMs: 60_000,
    })
    await expect(restarted.flushHeld()).resolves.toBeUndefined()
    expect(restarted.list().map((e) => e.workstream.id)).toEqual(["legacy"])
    fixture.cleanup()
  })

  test("a batch record that cannot be identified is skipped and the rest still load", () => {
    const fixture = tempHub()
    const { root } = fixture
    fixture.hub.create({ title: "Mixed", owner: null })
    const batches = join(root, "mixed", "batches")
    mkdirSync(batches, { recursive: true })
    writeFileSync(join(batches, "nameless.json"), JSON.stringify({ state: "sent" }))
    expect(new Store(root).readBatches("mixed")).toEqual([])
    fixture.cleanup()
  })
})
