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
  test("one block too many is saved, with a hint to check the page", () => {
    fill(LIMITS.pageBlocks)
    const result = put("extra", "More")
    expect(ids()).toContain("extra")
    expect(result.warnings).toHaveLength(1)
    expect(result.warnings[0]).toContain(`${LIMITS.pageBlocks + 1} live blocks`)
    expect(result.warnings[0]).toContain("up to date and on one topic")
    expect(put("b0", "Edited").warnings).toHaveLength(1)
  })

  test("prose over the budget is saved with the hint, but code and details do not count", () => {
    const long = "a".repeat(LIMITS.pageChars)
    expect(put("code", `\`\`\`\n${long}\n\`\`\``).warnings).toEqual([])
    expect(
      put("more", `<details>\n<summary>Log</summary>\n\n${long}\n\n</details>`).warnings,
    ).toEqual([])
    const over = put("body", `${long}a`)
    expect(ids()).toContain("body")
    // The block is also over its own soft limit, so the page hint is the second warning.
    expect(over.warnings.join("\n")).toContain(`${LIMITS.pageChars} characters`)
  })

  test("a write to a page over its limits, from before they existed, is saved with the hint", () => {
    put("body", "Short")
    // As a page written before the limit existed.
    const file = `${fixture.root}/page/blocks/body.mdx`
    writeFileSync(file, "a".repeat(LIMITS.pageChars * 2))
    expect(ids()).toEqual(["body"])
    expect(put("other", "More").warnings[0]).toContain("the soft limit is")
    expect(ids()).toContain("other")
    // Shrinking the page back within its limits brings no hint.
    expect(put("body", "Short again").warnings).toEqual([])
  })

  test("a reset writes the page as a whole, and the hint comes once", () => {
    const result = hub().putBlocks(
      "page",
      Array.from({ length: LIMITS.pageBlocks + 2 }, (_, i) => ({ id: `r${i}`, mdx: `Block ${i}` })),
      true,
    )
    const hints = result.flatMap((block) => block.warnings)
    expect(hints).toHaveLength(1)
    expect(hints[0]).toContain(`${LIMITS.pageBlocks + 2} live blocks`)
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
