import { afterEach, describe, expect, test } from "bun:test"
import type { Change } from "../src/hub/hub.ts"
import { tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

describe("block changes", () => {
  test("a new block has a version and no previous MDX", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    fixture.hub.create({ title: "Changes", owner: null })
    fixture.hub.putBlock("changes", "intro", "First text.")

    const view = fixture.hub.block("changes", "intro")
    expect(view.version).toBeGreaterThan(0)
    expect(view.createdAt).toBe(view.updatedAt)
    expect(view.previous).toBeUndefined()
  })

  test("an update bumps the version and keeps the previous MDX, one level", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    fixture.hub.create({ title: "Changes", owner: null })
    fixture.hub.putBlock("changes", "intro", "First text.")
    const first = fixture.hub.block("changes", "intro")
    fixture.hub.putBlock("changes", "intro", "Second text.")
    const second = fixture.hub.block("changes", "intro")
    fixture.hub.putBlock("changes", "intro", "Third text.")
    const third = fixture.hub.block("changes", "intro")

    expect(second.version).toBeGreaterThan(first.version)
    expect(third.version).toBeGreaterThan(second.version)
    expect(third.previous).toBe("Second text.")
    expect(third.createdAt).toBe(first.createdAt)
  })

  test("putting the same content again changes nothing", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    fixture.hub.create({ title: "Changes", owner: null })
    fixture.hub.putBlock("changes", "intro", "Same text.")
    const before = fixture.hub.block("changes", "intro")
    fixture.hub.putBlock("changes", "intro", "Same text.")
    const after = fixture.hub.block("changes", "intro")

    expect(after.version).toBe(before.version)
    expect(after.previous).toBeUndefined()
  })

  test("the change event names the blocks added or changed", () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    fixture.hub.create({ title: "Changes", owner: null })
    const events: Change[] = []
    fixture.hub.subscribe((change) => events.push(change))

    fixture.hub.putBlocks("changes", [
      { id: "a", mdx: "Alpha." },
      { id: "b", mdx: "Beta." },
    ])
    fixture.hub.putBlock("changes", "a", "Alpha, edited.")
    fixture.hub.putBlock("changes", "a", "Alpha, edited.")

    expect(events.map((e) => e.blocks)).toEqual([["a", "b"], ["a"], undefined])
  })
})
