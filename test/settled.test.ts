import { describe, expect, test } from "bun:test"
import { settledDecisions } from "@threadwrangler/pages/settled"
import { tempHub } from "./support.ts"

const LIVE = `<Decision question="Font?" by="you" at="2026-12-21T14:52">Hanken Grotesk</Decision>`
const ACTED = `<Decision question="Tokens?" by="you" at="2026-12-21T14:40" actedOn="https://example.com/pr/1">Use the v2 tokens</Decision>`
const SUPERSEDED = `<Decision question="Old?" by="you" at="2026-12-20T09:00" supersededBy="new">Old answer</Decision>`

describe("settledDecisions", () => {
  test("a Decision still waiting for the agent stays on the page", () => {
    expect(settledDecisions("d", LIVE)).toEqual({ live: LIVE, settled: [] })
  })

  test("a standalone acted-on or superseded Decision is cut out whole", () => {
    expect(settledDecisions("d", ACTED)).toEqual({ live: "", settled: [ACTED] })
    expect(settledDecisions("d", SUPERSEDED)).toEqual({ live: "", settled: [SUPERSEDED] })
  })

  test("inside Decisions, only the settled children are cut; the live ones stay", () => {
    const source = `<Decisions>\n${LIVE}\n${ACTED}\n</Decisions>`
    const split = settledDecisions("d", source)
    expect(split.settled).toEqual([ACTED])
    expect(split.live).toContain(LIVE)
    expect(split.live).not.toContain("Use the v2 tokens")
  })

  test("a Decisions list whose children are all settled leaves no live part", () => {
    const source = `<Decisions>\n${ACTED}\n${SUPERSEDED}\n</Decisions>`
    expect(settledDecisions("d", source)).toEqual({ live: "", settled: [ACTED, SUPERSEDED] })
  })

  test("text that is not a Decision is left exactly as written", () => {
    const source = "# Heading\n\nSome prose."
    expect(settledDecisions("d", source)).toEqual({ live: source, settled: [] })
  })
})

describe("the page keeps only current state", () => {
  test("an acted-on Decision is archived at once and is not on the live page", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Lint rollout", owner: "ses_owner" })
      fixture.hub.putBlock("lint-rollout", "live-question", LIVE)
      fixture.hub.putBlock("lint-rollout", "decided", ACTED)

      const view = fixture.hub.view("lint-rollout")
      expect(view.blocks.map((b) => b.id)).toEqual(["live-question"])
      expect(view.archives).toHaveLength(1)

      const archive = fixture.hub.archiveView("lint-rollout", view.archives[0]?.id ?? "")
      expect(archive.blocks.map((b) => b.block.id)).toEqual(["decided-1"])
      expect(archive.blocks[0]?.block.kind).toBe("Decision")
    } finally {
      fixture.cleanup()
    }
  })
})
