import { describe, expect, test } from "bun:test"
import { pendingCount } from "@threadwrangler/core"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { tempHub } from "./support.ts"

const decision = `<Decision question="Which palette?" by="you" at="2026-12-21T14:52" reason="Calmer." actedOn="https://example.test/pr/1">Ink &amp; cobalt</Decision>
`

describe("Decision", () => {
  test("parses as a settled block with no interaction", () => {
    const { kind, interactive } = describeBlock("palette", decision)
    expect(kind).toBe("Decision")
    expect(interactive).toBeNull()
  })

  test("accepts a compact Decisions list of Decision children", () => {
    const list = `<Decisions>
<Decision question="A?" by="you" at="2026-12-21T14:52">One</Decision>
<Decision question="B?" by="agent" at="2026-12-21T13:16" supersededBy="palette">Two</Decision>
</Decisions>
`
    expect(describeBlock("log", list).interactive).toBeNull()
  })

  test("rejects a missing attribute, a script link, a bad time and a foreign child", () => {
    const bad = [
      `<Decision by="you" at="2026-12-21T14:52">x</Decision>`,
      `<Decision question="q" by="you" at="2026-12-21T14:52" actedOn="javascript:alert(1)">x</Decision>`,
      `<Decision question="q" by="you" at="yesterday">x</Decision>`,
      `<Decisions>\n<Ask question="q"><Option id="a">A</Option><Option id="b">B</Option></Ask>\n</Decisions>`,
      `<Decisions></Decisions>`,
    ]
    for (const mdx of bad) expect(() => describeBlock("x", mdx)).toThrow()
  })

  test("a Decision waiting for the agent is never needs-you and does not move the turn to you", () => {
    const { hub, cleanup } = tempHub()
    try {
      // Without actedOn= it is still open; an acted-on one is archived at once (see settled.test).
      const waiting = decision.replace(' actedOn="https://example.test/pr/1"', "")
      const ws = hub.create({ title: "Palette", owner: null })
      hub.putBlock(ws.id, "palette", waiting, null)
      const view = hub.view(ws.id)
      expect(view.blocks.map((b) => pendingCount(b))).toEqual([0])
      expect(view.turn.turn).toBe("agent")
    } finally {
      cleanup()
    }
  })
})
