import { afterEach, describe, expect, test } from "bun:test"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which path?" allowText>
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

const asks = `<Asks title="Design">
  <Ask id="home" question="Where?" allowText>
    <Option id="a">Home</Option>
    <Option id="b">Page</Option>
  </Ask>
  <Ask id="undo" question="Undo?" allowText>
    <Option id="a">Hold</Option>
    <Option id="b">Forever</Option>
  </Ask>
</Asks>`

// Responses and block placements are ordered by millisecond; separate the steps that must differ.
const later = () => new Promise((resolve) => setTimeout(resolve, 5))

function fixture(id: string) {
  const f = tempHub()
  cleanup = f.cleanup
  f.hub.create({ title: id, id, owner: null })
  return f.hub
}

describe("old comments and answers follow their block", () => {
  test("a comment on a removed block is not on the live page", () => {
    const hub = fixture("retire-a")
    hub.putBlock("retire-a", "t", "Palette options?")
    hub.putBlock("retire-a", "keep", "Still here.")
    submitSeen(hub, "retire-a", [{ kind: "comment", block: "t", text: "Give me four" }])
    expect(hub.view("retire-a").events.some((e) => e.type === "response")).toBe(true)

    hub.removeBlock("retire-a", "t")

    const view = hub.view("retire-a")
    expect(view.events.some((e) => e.type === "response" && e.block === "t")).toBe(false)
    expect(view.blocks.map((b) => b.id)).toEqual(["keep"])
    // The archive still holds the discussion.
    const [archive] = view.archives
    expect(hub.archiveView("retire-a", archive?.id ?? "").blocks[0]?.comments).toHaveLength(1)
  })

  test("a put_blocks reset retires the comments of every block it replaced", async () => {
    const hub = fixture("retire-b")
    hub.putBlock("retire-b", "c1", "Old round.")
    submitSeen(hub, "retire-b", [{ kind: "comment", block: "c1", text: "Old remark" }])
    await later()

    hub.putBlocks("retire-b", [{ id: "c1", mdx: "New round." }], true)

    expect(hub.view("retire-b").events.some((e) => e.type === "response")).toBe(false)
    expect(hub.block("retire-b", "c1").comments).toEqual([])
  })

  test("an answer on a block that was removed no longer counts as answered", async () => {
    const hub = fixture("retire-c")
    hub.putBlock("retire-c", "decide", ask)
    submitSeen(hub, "retire-c", [{ kind: "answer", block: "decide", choice: ["a"] }])
    expect(hub.list()[0]?.needsYou).toBe(0)

    hub.removeBlock("retire-c", "decide")
    await later()
    hub.putBlock("retire-c", "decide", ask)

    expect(hub.block("retire-c", "decide").answered).toBe(false)
    expect(hub.list()[0]?.needsYou).toBe(1)
  })
})

describe("answered questions carry their free text", () => {
  test("an answered Ask reports its choice and note", () => {
    const hub = fixture("answered-a")
    hub.putBlock("answered-a", "decide", ask)
    submitSeen(hub, "answered-a", [
      { kind: "answer", block: "decide", choice: ["b"], text: "Because it is quicker" },
    ])

    expect(hub.block("answered-a", "decide")).toMatchObject({
      answered: true,
      chosen: ["b"],
      text: "Because it is quicker",
    })
  })

  test("each question of a group reports its own answer and note", () => {
    const hub = fixture("answered-b")
    hub.putBlock("answered-b", "design", asks)
    submitSeen(hub, "answered-b", [
      { kind: "answer", block: "design", question: "home", choice: ["a"], text: "Keep it" },
    ])

    const block = hub.block("answered-b", "design")
    expect(block.questions).toEqual([
      {
        id: "home",
        answered: true,
        chosen: ["a"],
        text: "Keep it",
        fingerprint: expect.any(String),
      },
      { id: "undo", answered: false, chosen: [], fingerprint: expect.any(String) },
    ])
    expect(block.answered).toBe(false)
  })
})
