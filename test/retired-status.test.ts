import { describe, expect, test } from "bun:test"
import { BlockError, describeBlock } from "@threadwrangler/pages/mdx"

const STORED = `<Status state="blocked" />\n\nWaiting for the supplier.`

const OLD_PLAN = `<Steps>\n<Step owner="Agent" when="today">Swap it</Step>\n</Steps>`

describe("a stored <Step owner=> from before the attribute became who", () => {
  test("still loads on read, and the owner is ignored", () => {
    const { kind, steps } = describeBlock("plan", OLD_PLAN, { internal: true })
    expect(kind).toBe("Steps")
    expect(steps).toHaveLength(1)
    expect(steps[0]?.who).toBeUndefined()
    expect(steps[0]?.when).toBe("today")
  })

  test("a write with owner= is refused, pointing to who", () => {
    expect(() => describeBlock("plan", OLD_PLAN, { limits: true })).toThrow("write who= instead")
  })
})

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
