import { describe, expect, test } from "bun:test"
import { wordDiff } from "../src/ui/diff.ts"
import { createSeen, readSeen, unseenBlocks } from "../src/ui/seen.ts"

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size
    },
  } as Storage
}

describe("seen state", () => {
  test("the first visit marks nothing and records what is shown", () => {
    const storage = memoryStorage()
    const seen = createSeen("alpha", storage)
    const blocks = [{ id: "a", version: 3 }]
    expect(seen.init(blocks)).toBe(true)
    expect(seen.unseen(blocks)).toEqual([])
    expect(readSeen("alpha", storage)).toEqual({ a: 3 })
  })

  test("a block id not seen is new; a higher version is updated", () => {
    const seen = { a: 3 }
    const blocks = [
      { id: "a", version: 4 },
      { id: "b", version: 1 },
      { id: "c", version: 2 },
    ]
    expect(unseenBlocks([{ id: "a", version: 3 }, ...blocks.slice(1)], seen)).toEqual([
      { id: "b", state: "new", version: 1 },
      { id: "c", state: "new", version: 2 },
    ])
    expect(unseenBlocks(blocks, seen)).toEqual([
      { id: "a", state: "updated", version: 4 },
      { id: "b", state: "new", version: 1 },
      { id: "c", state: "new", version: 2 },
    ])
  })

  test("no record for a workstream means nothing is marked", () => {
    expect(unseenBlocks([{ id: "a", version: 9 }], null)).toEqual([])
  })

  test("marking seen clears the named blocks and persists", () => {
    const storage = memoryStorage()
    const seen = createSeen("alpha", storage)
    seen.init([{ id: "a", version: 1 }])
    const next = [{ id: "a", version: 2 }]
    expect(seen.unseen(next)[0]?.state).toBe("updated")
    seen.markSeen(next, ["a"])
    expect(seen.unseen(next)).toEqual([])
    expect(readSeen("alpha", storage)).toEqual({ a: 2 })
  })
})

describe("word diff", () => {
  test("marks inserted and removed words", () => {
    const parts = wordDiff("the quick fox", "the slow fox")
    expect(parts.filter((p) => p.kind === "add").map((p) => p.text)).toEqual(["slow"])
    expect(parts.filter((p) => p.kind === "del").map((p) => p.text)).toEqual(["quick"])
  })
})
