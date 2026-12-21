import { afterEach, describe, expect, test } from "bun:test"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

// No allowText: every Ask takes a typed answer on its own.
const ask = `<Ask question="Which path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

describe("a typed answer", () => {
  test("an Ask without allowText accepts a text-only answer", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "free", owner: "root" })
    f.hub.putBlock("free", "decision", ask)

    submitSeen(f.hub, "free", [
      { kind: "answer", block: "decision", choice: [], text: "Neither, do C" },
    ])
    await f.hub.flushHeld()

    const block = f.hub.view("free").blocks[0]
    expect(block?.answered).toBe(true)
    expect(block?.text).toBe("Neither, do C")
    expect(block?.chosen).toEqual([])
  })
})
