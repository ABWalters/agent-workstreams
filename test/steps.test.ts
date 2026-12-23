import { describe, expect, test } from "bun:test"
import { BlockError, describeBlock } from "@status-hub/pages/mdx"
import { BatchError } from "@status-hub/rules"
import { checkBatch } from "../src/hub/batch.ts"

const PLAN = `<Steps>
<Step owner="Agent" when="today">Swap theme.css to the v2 tokens</Step>
<Step owner="You" when="before the build">Confirm the fonts</Step>
</Steps>`

// The same two lines in the other order.
const REORDERED = `<Steps>
<Step owner="You" when="before the build">Confirm the fonts</Step>
<Step owner="Agent" when="today">Swap theme.css to the v2 tokens</Step>
</Steps>`

const [SWAP, FONTS] = describeBlock("plan", PLAN).steps.map((s) => s.id)

describe("<Steps> and <Step>", () => {
  test("parses one line per Step with its owner and time", () => {
    const described = describeBlock("plan", PLAN)
    expect(described.kind).toBe("Steps")
    expect(described.interactive).toBeNull()
    expect(described.steps).toEqual([
      { id: SWAP, text: "Swap theme.css to the v2 tokens", owner: "Agent", when: "today" },
      { id: FONTS, text: "Confirm the fonts", owner: "You", when: "before the build" },
    ])
  })

  test("a step's id comes from its content: reordering keeps it, and identical lines differ", () => {
    const moved = describeBlock("plan", REORDERED).steps.map((s) => s.id)
    expect(moved).toEqual([FONTS, SWAP])
    const twins = describeBlock(
      "plan",
      `<Steps>\n<Step owner="You">Same line</Step>\n<Step owner="You">Same line</Step>\n</Steps>`,
    ).steps.map((s) => s.id)
    expect(twins[0]).not.toBe(twins[1])
    expect(new Set(twins).size).toBe(2)
  })

  test("a Steps block never counts as an Ask or an ActionRequired", () => {
    expect(describeBlock("plan", PLAN).interactive).toBeNull()
  })

  test("rejects a Steps with no Step, anything but Steps inside, and a Step without text", () => {
    expect(() => describeBlock("p", "<Steps>\n</Steps>")).toThrow(BlockError)
    expect(() => describeBlock("p", "<Steps>\nhello\n</Steps>")).toThrow(/only <Step>s/)
    expect(() => describeBlock("p", `<Steps>\n<Step owner="You"></Step>\n</Steps>`)).toThrow(
      /needs its text/,
    )
  })

  test("rejects a Step outside Steps", () => {
    expect(() => describeBlock("p", `<Step owner="You">Do it</Step>`)).toThrow(
      /must sit inside <Steps>/,
    )
  })
})

describe("leave-out items", () => {
  const lookup = (block: string) =>
    block === "plan" ? { interactive: null, steps: describeBlock("plan", PLAN).steps } : undefined

  test("a leave item names a step of a Steps block and is stored with its line", () => {
    const [item] = checkBatch([{ kind: "leave", block: "plan", step: SWAP }], lookup, new Set())
    expect(item).toMatchObject({ kind: "leave", block: "plan", step: SWAP })
    expect(item?.line).toContain("Swap theme.css to the v2 tokens")
  })

  test("rejects an unknown step, a step already left out, and a step left out twice in one batch", () => {
    const check = (raw: unknown, left = new Set<string>()) =>
      checkBatch(raw, lookup, new Set(), left)
    expect(() => check([{ kind: "leave", block: "plan", step: "step-deadbeef" }])).toThrow(
      BatchError,
    )
    expect(() =>
      check([{ kind: "leave", block: "plan", step: SWAP }], new Set([`plan/${SWAP}`])),
    ).toThrow(BatchError)
    expect(() =>
      check([
        { kind: "leave", block: "plan", step: FONTS },
        { kind: "leave", block: "plan", step: FONTS },
      ]),
    ).toThrow(BatchError)
  })

  test("a leave on a block with no steps is rejected", () => {
    expect(() =>
      checkBatch(
        [{ kind: "leave", block: "other", step: SWAP }],
        () => ({ interactive: null, steps: [] }),
        new Set(),
      ),
    ).toThrow(BatchError)
  })
})
