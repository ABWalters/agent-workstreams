import { afterEach, describe, expect, test } from "bun:test"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

function fixture(id: string) {
  const f = tempHub()
  cleanup = f.cleanup
  f.hub.create({ title: id, id, owner: null })
  return f.hub
}

describe("put_blocks and reset", () => {
  test("reset archives the old blocks and replaces the page in one step", () => {
    const hub = fixture("reset-a")
    hub.putBlock("reset-a", "old-a", "Round one.")
    hub.putBlock("reset-a", "old-b", "Round one again.")

    hub.putBlocks("reset-a", [{ id: "new", mdx: "Round two." }], true)

    expect(hub.getPage("reset-a").blocks.map((b) => b.id)).toEqual(["new"])
    const [archive] = hub.view("reset-a").archives
    expect(archive).toMatchObject({ reason: "reset", blocks: 2 })
    const archived = hub.archiveView("reset-a", archive?.id ?? "")
    expect(archived.blocks.map((b) => b.block.id)).toEqual(["old-a", "old-b"])
  })

  test("an invalid block rejects the whole call and changes nothing", () => {
    const hub = fixture("reset-b")
    hub.putBlock("reset-b", "keep", "Still here.")

    expect(() =>
      hub.putBlocks(
        "reset-b",
        [
          { id: "fine", mdx: "Fine." },
          { id: "bad", mdx: "import x from 'y'" },
        ],
        true,
      ),
    ).toThrow(/block "bad" line 1/)

    expect(hub.getPage("reset-b").blocks.map((b) => b.id)).toEqual(["keep"])
    expect(hub.view("reset-b").archives).toHaveLength(0)
  })

  test("a reset clears needs-you from the archived Asks", () => {
    const hub = fixture("reset-c")
    hub.putBlock("reset-c", "decision", ask)
    expect(hub.list()[0]?.needsYou).toBe(1)

    hub.putBlocks("reset-c", [{ id: "note", mdx: "Plain." }], true)

    expect(hub.list()[0]?.needsYou).toBe(0)
  })

  test("a block reused after a reset does not inherit the old answer", async () => {
    const hub = fixture("reset-d")
    hub.putBlock("reset-d", "decision", ask)
    submitSeen(hub, "reset-d", [{ kind: "answer", block: "decision", choice: ["a"] }])
    expect(hub.list()[0]?.needsYou).toBe(0)

    hub.putBlocks("reset-d", [{ id: "decision", mdx: ask }], true)

    expect(hub.list()[0]?.needsYou).toBe(1)
    expect(hub.block("reset-d", "decision").answered).toBe(false)
  })
})

describe("comments follow the block", () => {
  test("changing a block's content marks its comments outdated", () => {
    const hub = fixture("threads-a")
    hub.putBlock("threads-a", "progress", "Working.")
    submitSeen(hub, "threads-a", [{ kind: "comment", block: "progress", text: "Why?" }])
    expect(hub.block("threads-a", "progress").comments.map((t) => t.status)).toEqual(["current"])

    hub.putBlock("threads-a", "progress", "Done now.")

    expect(hub.block("threads-a", "progress").comments.map((t) => t.status)).toEqual(["outdated"])
  })

  test("re-putting the same content keeps the comments current", () => {
    const hub = fixture("threads-b")
    hub.putBlock("threads-b", "progress", "Working.")
    submitSeen(hub, "threads-b", [{ kind: "comment", block: "progress", text: "Why?" }])

    hub.putBlock("threads-b", "progress", "Working.")

    expect(hub.block("threads-b", "progress").comments.map((t) => t.status)).toEqual(["current"])
  })

  test("resolve_comments collapses a block's comments as resolved", () => {
    const hub = fixture("threads-c")
    hub.putBlock("threads-c", "progress", "Working.")
    submitSeen(hub, "threads-c", [{ kind: "comment", block: "progress", text: "Why?" }])

    hub.resolveComments("threads-c", "progress")

    expect(hub.block("threads-c", "progress").comments.map((t) => t.status)).toEqual(["resolved"])
  })

  test("removing a block archives its comments with it", () => {
    const hub = fixture("threads-d")
    hub.putBlock("threads-d", "progress", "Working.")
    submitSeen(hub, "threads-d", [{ kind: "comment", block: "progress", text: "Why?" }])

    hub.removeBlock("threads-d", "progress")

    const [archive] = hub.view("threads-d").archives
    const archived = hub.archiveView("threads-d", archive?.id ?? "")
    expect(archived.blocks[0]?.comments.map((c) => c.text)).toEqual(["Why?"])
    expect(hub.getPage("threads-d").blocks).toHaveLength(0)
  })
})
