import { describe, expect, test } from "bun:test"
import { BlockError, describeBlock } from "@threadwrangler/pages/mdx"

const STORED = `<Status state="blocked" />\n\nWaiting for the supplier.`

describe("a stored <Status> block from before the block was removed", () => {
  test("still loads when the page is read, and its other text still shows", () => {
    const { kind, tree } = describeBlock("note", STORED, { internal: true })
    expect(kind).toBe("markdown")
    expect(JSON.stringify(tree)).toContain("Waiting for the supplier.")
  })

  test("a write of one is refused", () => {
    expect(() => describeBlock("note", STORED, { limits: true })).toThrow(BlockError)
    expect(() => describeBlock("note", STORED, { limits: true })).toThrow(
      "is not an allowed component",
    )
  })
})
