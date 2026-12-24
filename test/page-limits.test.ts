import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { LIMITS } from "@threadwrangler/pages/limits"
import { tempHub } from "./support.ts"

let fixture: ReturnType<typeof tempHub>
const hub = () => fixture.hub
const put = (id: string, mdx: string) => hub().putBlock("page", id, mdx)
const ids = () =>
  hub()
    .getPage("page")
    .blocks.map((b) => b.id)

beforeEach(() => {
  fixture = tempHub()
  hub().create({ title: "Page", owner: null })
})
afterEach(() => fixture.cleanup())

const fill = (count: number) =>
  hub().putBlocks(
    "page",
    Array.from({ length: count }, (_, i) => ({ id: `b${i}`, mdx: `Block ${i}` })),
  )

describe("page limits", () => {
  test("one block too many is refused with the totals, and nothing is saved", () => {
    fill(LIMITS.pageBlocks)
    expect(() => put("extra", "More")).toThrow(`${LIMITS.pageBlocks + 1} live blocks`)
    expect(ids()).not.toContain("extra")
    expect(() => put("b0", "Edited")).not.toThrow()
  })

  test("prose over the budget is refused, but code and details do not count", () => {
    const long = "a".repeat(LIMITS.pageChars)
    put("code", `\`\`\`\n${long}\n\`\`\``)
    put("more", `<details>\n<summary>Log</summary>\n\n${long}\n\n</details>`)
    expect(() => put("body", `${long}a`)).toThrow(`${LIMITS.pageChars} characters`)
  })

  test("an over-limit page loads and can only be shrunk", () => {
    put("body", "Short")
    // As a page written before the limit existed.
    const file = `${fixture.root}/page/blocks/body.mdx`
    writeFileSync(file, "a".repeat(LIMITS.pageChars * 2))
    expect(ids()).toEqual(["body"])
    expect(() => put("other", "More")).toThrow("the limit is")
    expect(() => put("body", "a".repeat(LIMITS.pageChars + 1))).not.toThrow()
  })
})

describe("the hint about old blocks", () => {
  const revise = (times: number) => {
    for (let n = 0; n < times; n++) put("progress", `Round ${n}`)
  }

  test("names a block after four revisions without a change to it", () => {
    put("intro", "## Background\n\nWhy we are here.")
    revise(3)
    expect(hub().outdatedHint("page")).toBe("")
    put("progress", "Another round")
    expect(hub().outdatedHint("page")).toContain('intro ("Background")')
    expect(hub().outdatedHint("page")).not.toContain("progress")
  })

  test("unchanged rewrites neither count as a revision nor refresh a block", () => {
    put("intro", "Background")
    for (let n = 0; n < 6; n++) put("intro", "Background")
    expect(hub().outdatedHint("page")).toBe("")
    revise(4)
    put("intro", "Background")
    hub().putBlocks(
      "page",
      [
        { id: "intro", mdx: "Background" },
        { id: "progress", mdx: "After reset" },
      ],
      true,
    )
    expect(hub().outdatedHint("page")).toContain("intro")
  })

  test("never names a block with an open question", () => {
    put(
      "ask",
      '<Ask question="Go?">\n  <Option id="y">Yes</Option>\n  <Option id="n">No</Option>\n</Ask>',
    )
    revise(5)
    expect(hub().outdatedHint("page")).toBe("")
  })
})
