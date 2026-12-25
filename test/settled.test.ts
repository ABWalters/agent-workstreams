import { describe, expect, test } from "bun:test"
import { cutDecisions } from "@threadwrangler/pages/settled"
import { Store } from "../src/store/store.ts"
import { tempHub } from "./support.ts"

const LIVE = `<Decision question="Font?" by="you" at="2026-12-21T14:52">Hanken Grotesk</Decision>`
const ACTED = `<Decision question="Tokens?" by="you" at="2026-12-21T14:40" actedOn="https://example.com/pr/1">Use the v2 tokens</Decision>`
const SUPERSEDED = `<Decision question="Old?" by="you" at="2026-12-20T09:00" supersededBy="new">Old answer</Decision>`

const settledDecisions = (block: string, source: string) => {
  const { live, cut } = cutDecisions(block, source, (d) => d.done)
  return { live, settled: cut.map((d) => d.mdx) }
}

describe("cutDecisions", () => {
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
      fixture.hub.putBlock("lint-rollout", "decided", ACTED)
      fixture.hub.putBlock("lint-rollout", "live-question", LIVE)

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

const decided = (answer: string) =>
  `<Decision question="${answer}?" by="you" at="2026-12-21T14:52">${answer}</Decision>`

describe("a Decision lasts until the next page write", () => {
  const setup = () => {
    const fixture = tempHub()
    fixture.hub.create({ title: "Palette", id: "p", owner: null })
    const page = () =>
      fixture.hub
        .getPage("p")
        .blocks.map((b) => `${b.id}: ${b.mdx}`)
        .join("\n")
    const earlier = () =>
      new Store(fixture.root).readArchives("p").flatMap((a) => a.blocks.map((b) => b.mdx))
    return { ...fixture, page, earlier }
  }

  test("any later page write moves it to the earlier versions", () => {
    const writes = [
      (hub: ReturnType<typeof setup>["hub"]) => hub.putBlock("p", "other", "Note two."),
      (hub: ReturnType<typeof setup>["hub"]) => hub.putBlocks("p", [{ id: "x", mdx: "X." }]),
      (hub: ReturnType<typeof setup>["hub"]) => hub.removeBlock("p", "note"),
      (hub: ReturnType<typeof setup>["hub"]) => hub.moveBlock("p", "note", null),
      (hub: ReturnType<typeof setup>["hub"]) => hub.finish("p"),
    ]
    for (const write of writes) {
      const f = setup()
      try {
        f.hub.putBlock("p", "note", "Note.")
        f.hub.putBlock("p", "decision", decided("Ink"))
        expect(f.page()).toContain("Ink")
        write(f.hub)
        expect(f.page()).not.toContain("Ink")
        expect(f.earlier().join()).toContain("Ink")
      } finally {
        f.cleanup()
      }
    }
  })

  test("state changes and notes do not count", () => {
    const f = setup()
    try {
      f.hub.putBlock("p", "decision", decided("Ink"))
      f.hub.setState("p", "active", "Working")
      f.hub.notify("p", "Still going")
      expect(f.page()).toContain("Ink")
    } finally {
      f.cleanup()
    }
  })

  test("sending it again does not bring it back, before or after it left", () => {
    const f = setup()
    try {
      f.hub.putBlock("p", "decision", decided("Ink"))
      f.hub.putBlock("p", "decision", decided("Ink"))
      expect(f.page()).toBe("")
      f.hub.putBlocks("p", [{ id: "again", mdx: decided("Ink") }], true)
      expect(f.page()).toBe("")
      expect(f.earlier().filter((mdx) => mdx === decided("Ink"))).toHaveLength(1)
    } finally {
      f.cleanup()
    }
  })

  test("the same link label with another target is a new answer", () => {
    const f = setup()
    const linked = (to: string) => decided("Deploy").replace(">Deploy<", `>[Here](${to})<`)
    try {
      f.hub.putBlock("p", "decision", linked("https://example.com/staging"))
      f.hub.putBlock("p", "decision", linked("https://example.com/production"))
      expect(f.page()).toContain("production")
    } finally {
      f.cleanup()
    }
  })

  test("in a list, the old ones leave and only the new one stays", () => {
    const f = setup()
    const list = (...answers: string[]) =>
      `Summary.\n\n<Decisions>\n${answers.map(decided).join("\n")}\n</Decisions>`
    try {
      f.hub.putBlock("p", "decisions", list("Ink", "Sand"))
      f.hub.putBlock("p", "decisions", list("Ink", "Sand", "Moss"))
      expect(f.page()).toContain("Summary.")
      expect(f.page()).toContain("Moss")
      expect(f.page()).not.toContain("Ink")
      expect(f.page()).not.toContain("Sand")
      f.hub.putBlock("p", "other", "Next.")
      expect(f.page()).not.toContain("Moss")
      expect(f.page()).toContain("Summary.")
    } finally {
      f.cleanup()
    }
  })

  test("a stale one from before this rule is cleared by the next write", () => {
    const f = setup()
    try {
      f.hub.putBlock("p", "decision", decided("Ink"))
      const store = new Store(f.root)
      const { shownDecisions: _, ...page } = store.readPage("p")
      store.writePage(page)
      f.hub.putBlock("p", "other", "Next.")
      expect(f.page()).toBe("other: Next.")
    } finally {
      f.cleanup()
    }
  })
})
