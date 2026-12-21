import { describe, expect, test } from "bun:test"
import type { BlockView, Interactive } from "../src/shared/types.ts"
import { attentionItems, shortcutFor, undeliveredBlocks } from "../src/ui/attention.ts"
import type { Stored } from "../src/ui/drafts.ts"

const NO_DRAFTS: Stored = {
  seen: {},
  answers: {},
  done: [],
  left: [],
  comments: [],
  compose: null,
  reply: "",
  replyImages: [],
}

function block(id: string, interactive: Interactive | null, extra: Partial<BlockView> = {}) {
  return {
    id,
    kind: "Ask",
    tree: {
      type: "root",
      children: [{ type: "heading", children: [{ type: "text", value: id }] }],
    },
    interactive,
    answered: false,
    chosen: [],
    changed: null,
    threads: [],
    version: 1,
    createdAt: "2026-12-21T10:00:00Z",
    updatedAt: "2026-12-21T10:00:00Z",
    ...extra,
  } as BlockView
}

const ask = (question: string): Interactive => ({
  type: "ask",
  question,
  multi: false,
  allowText: false,
  options: [],
})

const asks = (ids: string[]): Interactive => ({
  type: "asks",
  title: "Two questions",
  asks: ids.map((id) => ({ id, question: `Q ${id}`, multi: false, allowText: false, options: [] })),
})

describe("attentionItems", () => {
  test("counts each unanswered question inside an Asks group and skips answered ones", () => {
    const b = block("plan", asks(["a", "b", "c"]), {
      questions: [
        { id: "a", answered: true, chosen: ["x"] },
        { id: "b", answered: false, chosen: [] },
        { id: "c", answered: false, chosen: [] },
      ],
    } as Partial<BlockView>)
    const items = attentionItems({ blocks: [b], drafts: NO_DRAFTS, unseen: [], undelivered: [] })
    expect(items.map((i) => [i.kind, i.label])).toEqual([
      ["question", "Q b"],
      ["question", "Q c"],
    ])
  })

  test("leaves out an answered Ask and includes an open ActionRequired", () => {
    const answered = block("done-ask", ask("Which?"), { answered: true })
    const open = block("step", { type: "action", label: "Rotate the key", body: "" })
    const items = attentionItems({
      blocks: [answered, open],
      drafts: NO_DRAFTS,
      unseen: [],
      undelivered: [],
    })
    expect(items).toEqual([
      { key: "step:action", block: "step", kind: "action", label: "Rotate the key" },
    ])
  })

  test("a drafted answer or tick ticks the item off and shows one draft row until sent", () => {
    const q = block("q", ask("Which path?"))
    const act = block("act", { type: "action", label: "Ship", body: "" })
    const drafts: Stored = {
      ...NO_DRAFTS,
      answers: { q: { choice: ["a"], text: "" } },
      done: ["act"],
    }
    const items = attentionItems({ blocks: [q, act], drafts, unseen: [], undelivered: [] })
    expect(items.map((i) => [i.block, i.kind])).toEqual([
      ["q", "draft"],
      ["act", "draft"],
    ])
  })

  test("a comment draft on a block is a draft row; a blank answer draft is not", () => {
    const b = block("b", ask("Q?"))
    const withComment: Stored = {
      ...NO_DRAFTS,
      comments: [{ id: "c1", block: "b", text: "hm", at: "2026-12-21T10:00:00Z" }],
    }
    const blank: Stored = { ...NO_DRAFTS, answers: { b: { choice: [], text: "  " } } }
    // A comment does not answer the question, so the question stays open beside the draft row.
    expect(
      attentionItems({ blocks: [b], drafts: withComment, unseen: [], undelivered: [] }).map(
        (i) => i.kind,
      ),
    ).toEqual(["question", "draft"])
    expect(
      attentionItems({ blocks: [b], drafts: blank, unseen: [], undelivered: [] }).map(
        (i) => i.kind,
      ),
    ).toEqual(["question"])
  })

  test("includes unseen blocks and keeps page order across kinds", () => {
    const first = block("first", null)
    const second = block("second", ask("Second?"))
    const third = block("third", { type: "action", label: "Third", body: "" })
    const items = attentionItems({
      blocks: [first, second, third],
      drafts: NO_DRAFTS,
      unseen: [
        { id: "third", state: "updated", version: 2 },
        { id: "first", state: "new", version: 1 },
      ],
      undelivered: [],
    })
    expect(items.map((i) => `${i.block}:${i.kind}`)).toEqual([
      "first:unseen",
      "second:question",
      "third:action",
      "third:unseen",
    ])
    expect(items[0]?.label).toBe("New: first")
    // An action is named by its label.
    expect(items[3]?.label).toBe("Updated: Third")
  })

  test("flags outdated comment threads and undelivered blocks", () => {
    const b = block("b", null, {
      threads: [{ id: "t", at: "x", text: "old", status: "outdated" }],
    } as Partial<BlockView>)
    const items = attentionItems({
      blocks: [b],
      drafts: NO_DRAFTS,
      unseen: [],
      undelivered: ["b"],
    })
    expect(items.map((i) => i.kind)).toEqual(["outdated", "undelivered"])
  })

  test("is empty when everything is answered and seen", () => {
    const b = block("b", ask("Q?"), { answered: true })
    expect(attentionItems({ blocks: [b], drafts: NO_DRAFTS, unseen: [], undelivered: [] })).toEqual(
      [],
    )
  })
})

describe("undeliveredBlocks", () => {
  test("maps undelivered batches to the blocks their items were on", () => {
    const events = [
      {
        type: "response",
        batch: "b1",
        block: "x",
        id: "1",
        at: "t",
        workstream: "w",
        kind: "answer",
      },
      {
        type: "response",
        batch: "b2",
        block: "y",
        id: "2",
        at: "t",
        workstream: "w",
        kind: "done",
      },
      {
        type: "response",
        batch: "b1",
        block: null,
        id: "3",
        at: "t",
        workstream: "w",
        kind: "reply",
      },
    ] as never[]
    expect(undeliveredBlocks(["b1"], events)).toEqual(["x"])
  })
})

describe("shortcutFor", () => {
  const target = (tagName: string) => ({ tagName })

  test("maps n, j, k, t and Escape", () => {
    expect(shortcutFor({ key: "n", target: target("BODY") })).toBe("needs")
    expect(shortcutFor({ key: "j", target: target("DIV") })).toBe("next")
    expect(shortcutFor({ key: "k", target: target("DIV") })).toBe("prev")
    expect(shortcutFor({ key: "t", target: target("BODY") })).toBe("activity")
    expect(shortcutFor({ key: "Escape", target: target("BUTTON") })).toBe("close")
  })

  test("Shift+N and ] go to the next workstream that needs you", () => {
    expect(shortcutFor({ key: "N", target: target("BODY") })).toBe("workstream")
    expect(shortcutFor({ key: "]", target: target("BODY") })).toBe("workstream")
    expect(shortcutFor({ key: "n", target: target("BODY") })).toBe("needs")
  })

  test("is skipped while focus is in an input, a textarea or a select", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(shortcutFor({ key: "n", target: target(tagName) })).toBeNull()
      expect(shortcutFor({ key: "Escape", target: target(tagName) })).toBeNull()
    }
    expect(
      shortcutFor({ key: "j", target: { tagName: "DIV", isContentEditable: true } }),
    ).toBeNull()
  })

  test("is skipped with a modifier and for other keys", () => {
    expect(shortcutFor({ key: "n", ctrlKey: true, target: target("BODY") })).toBeNull()
    expect(shortcutFor({ key: "t", metaKey: true, target: target("BODY") })).toBeNull()
    expect(shortcutFor({ key: "x", target: target("BODY") })).toBeNull()
  })
})
