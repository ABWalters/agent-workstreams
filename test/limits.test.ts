import { describe, expect, test } from "bun:test"
import { topicFor } from "@threadwrangler/mcp"
import { LIMITS, markdownWarning } from "@threadwrangler/pages/limits"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { Store } from "../src/store/store.ts"
import { tempHub } from "./support.ts"

// Each write-time limit, checked at the limit (accepted) and one character over (rejected). The
// check runs the real validator with the write limits on, as a put_block call does.
const chars = (n: number) => "a".repeat(n)
const ASK = (question: string) =>
  `<Ask question="${question}">\n  <Option id="a">Yes</Option>\n  <Option id="b">No</Option>\n</Ask>`
const ASKS = (title: string) =>
  `<Asks title="${title}">\n  <Ask id="x" question="X?">\n    <Option id="a">A</Option>\n    <Option id="b">B</Option>\n  </Ask>\n  <Ask id="y" question="Y?">\n    <Option id="a">A</Option>\n    <Option id="b">B</Option>\n  </Ask>\n</Asks>`
const OPTION = (label: string) =>
  `<Ask question="Pick?">\n  <Option id="a">${label}</Option>\n  <Option id="b">No</Option>\n</Ask>`
const DECISION = (attrs: string, answer: string) =>
  `<Decision ${attrs} by="you" at="2026-12-21T14:52">${answer}</Decision>`
const ACTION = (label: string, body: string) =>
  `<ActionRequired label="${label}">${body}</ActionRequired>`
const items = (n: number) =>
  `<ActionRequired label="Do it">\n${Array(n).fill("- step").join("\n")}\n</ActionRequired>`
const STEP = (text: string) => `<Steps>\n  <Step>${text}</Step>\n</Steps>`
const IMAGE = (alt: string) => `<Image file="/abs/path/shot.png" alt="${alt}" />`

type Rule = { name: string; max: number; write: (n: number) => string }

const RULES: Rule[] = [
  { name: "Ask question", max: LIMITS.question, write: (n) => ASK(chars(n)) },
  { name: "Asks title", max: LIMITS.question, write: (n) => ASKS(chars(n)) },
  { name: "Option label", max: LIMITS.optionLabel, write: (n) => OPTION(chars(n)) },
  {
    name: "Decision question",
    max: LIMITS.decisionQuestion,
    write: (n) => DECISION(`question="${chars(n)}"`, "Ink"),
  },
  {
    name: "Decision answer",
    max: LIMITS.decisionAnswer,
    write: (n) => DECISION(`question="Palette?"`, chars(n)),
  },
  {
    name: "Decision reason",
    max: LIMITS.decisionReason,
    write: (n) => DECISION(`question="Palette?" reason="${chars(n)}"`, "Ink"),
  },
  {
    name: "Notification",
    max: LIMITS.notification,
    write: (n) => `<Notification>${chars(n)}</Notification>`,
  },
  {
    name: "ActionRequired label",
    max: LIMITS.actionLabel,
    write: (n) => ACTION(chars(n), "Do it."),
  },
  {
    name: "ActionRequired instructions",
    max: LIMITS.actionBody,
    write: (n) => ACTION("Do it", chars(n)),
  },
  { name: "Step text", max: LIMITS.step, write: (n) => STEP(chars(n)) },
  { name: "Image alt", max: LIMITS.alt, write: (n) => IMAGE(chars(n)) },
]

describe("write-time length limits in MDX", () => {
  for (const rule of RULES) {
    test(`${rule.name}: accepted at ${rule.max}, rejected at ${rule.max + 1}`, () => {
      expect(() => describeBlock("b", rule.write(rule.max), { limits: true })).not.toThrow()
      expect(() => describeBlock("b", rule.write(rule.max + 1), { limits: true })).toThrow(
        `the limit is ${rule.max}`,
      )
    })
  }

  test("ActionRequired list items: six accepted, seven rejected", () => {
    expect(() => describeBlock("b", items(LIMITS.actionItems), { limits: true })).not.toThrow()
    expect(() => describeBlock("b", items(LIMITS.actionItems + 1), { limits: true })).toThrow(
      `${LIMITS.actionItems + 1} list items`,
    )
  })

  test("a Decision answer and an Ask question are one line", () => {
    expect(() =>
      describeBlock("b", DECISION(`question="Palette?"`, "Ink\nand cobalt"), { limits: true }),
    ).toThrow("must be one line")
    expect(() => describeBlock("b", ASK("Two\nlines?"), { limits: true })).toThrow(
      "must be one line",
    )
  })

  test("without the write limits a long stored block still reads", () => {
    expect(() => describeBlock("b", RULES[0]?.write(LIMITS.question + 50) ?? "")).not.toThrow()
    expect(() => describeBlock("b", RULES[6]?.write(LIMITS.notification + 50) ?? "")).not.toThrow()
  })
})

describe("write-time limits on thread fields", () => {
  test("title: accepted at 80, rejected at 81, one line", () => {
    const fixture = tempHub()
    try {
      expect(() => fixture.hub.create({ title: chars(LIMITS.title), owner: null })).not.toThrow()
      expect(() => fixture.hub.create({ title: chars(LIMITS.title + 1), owner: null })).toThrow(
        `the limit is ${LIMITS.title}`,
      )
      expect(() => fixture.hub.create({ title: "two\nlines", owner: null })).toThrow("one line")
    } finally {
      fixture.cleanup()
    }
  })

  test("summary on create, set_state and finish: accepted at 100, rejected at 101", () => {
    const fixture = tempHub()
    try {
      const ws = fixture.hub.create({ title: "Limits", owner: null })
      const at = chars(LIMITS.summary)
      const over = chars(LIMITS.summary + 1)
      expect(() => fixture.hub.setState(ws.id, "active", at)).not.toThrow()
      expect(() => fixture.hub.setState(ws.id, "active", over)).toThrow(
        `the limit is ${LIMITS.summary}`,
      )
      expect(() => fixture.hub.finish(ws.id, over)).toThrow(`the limit is ${LIMITS.summary}`)
      expect(() => fixture.hub.create({ title: "More", summary: over, owner: null })).toThrow(
        `the limit is ${LIMITS.summary}`,
      )
    } finally {
      fixture.cleanup()
    }
  })

  test("notify: accepted at 200, rejected at 201", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Notes", owner: null })
      expect(() => fixture.hub.notify("notes", chars(LIMITS.notification))).not.toThrow()
      expect(() => fixture.hub.notify("notes", chars(LIMITS.notification + 1))).toThrow(
        `the limit is ${LIMITS.notification}`,
      )
    } finally {
      fixture.cleanup()
    }
  })

  test("a settled Decision is checked too, though it is archived rather than kept", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Palette", owner: null })
      const settled = DECISION(
        `question="Palette?" actedOn="https://example.test/pr/1"`,
        chars(101),
      )
      expect(() => fixture.hub.putBlock("palette", "decision", settled)).toThrow(
        `the limit is ${LIMITS.decisionAnswer}`,
      )
    } finally {
      fixture.cleanup()
    }
  })
})

describe("the limit error", () => {
  test("names the block, the line, the limit, the actual length and the fix", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Notes", owner: null })
      const mdx = `Intro\n\n<Notification>${chars(LIMITS.notification + 1)}</Notification>`
      let message = ""
      try {
        fixture.hub.putBlock("notes", "status", mdx)
      } catch (error) {
        message = (error as Error).message
      }
      expect(message).toContain(`block "status" line 3`)
      expect(message).toContain(`is ${LIMITS.notification + 1} characters`)
      expect(message).toContain(`the limit is ${LIMITS.notification}`)
      expect(message).toMatch(/Cut the note|Shorten|Give only|Keep|Put|Use/)
      expect(topicFor(message)).toBe("limits")
    } finally {
      fixture.cleanup()
    }
  })

  test("a thread field's limit error points to the limits topic too", () => {
    expect(topicFor(`title is 81 characters; the limit is ${LIMITS.title}. Shorten it.`)).toBe(
      "limits",
    )
    expect(topicFor(`summary must be one line; remove the line break.`)).toBe("limits")
  })
})

describe("the Markdown warning", () => {
  test("a Markdown block at the soft limits gets no warning; over either size, one warning", () => {
    expect(markdownWarning("md", chars(LIMITS.markdownChars))).toBeNull()
    expect(markdownWarning("md", chars(LIMITS.markdownChars + 1))).toContain(
      `"md" is ${LIMITS.markdownChars + 1} characters`,
    )
    const lines = (n: number) => Array(n).fill("x").join("\n")
    expect(markdownWarning("md", lines(LIMITS.markdownLines))).toBeNull()
    expect(markdownWarning("md", lines(LIMITS.markdownLines + 1))).toContain(
      `${LIMITS.markdownLines + 1} lines`,
    )
  })

  test("a long Markdown write saves the block and returns the warning, not an error", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Long", owner: null })
      const result = fixture.hub.putBlock("long", "body", chars(LIMITS.markdownChars + 1))
      expect(result.warnings).toHaveLength(1)
      expect(result.warnings[0]).toContain("soft limit")
      expect(fixture.hub.block("long", "body").kind).toBe("markdown")
    } finally {
      fixture.cleanup()
    }
  })

  test("a block within the soft limits returns no warning", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Short", owner: null })
      expect(fixture.hub.putBlock("short", "body", "A short note.").warnings).toEqual([])
    } finally {
      fixture.cleanup()
    }
  })
})

describe("stored blocks over a limit still load", () => {
  test("a block written over the limit on disk is read, not rejected", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Old", owner: null })
      fixture.hub.putBlock("old", "ask", ASK("Short?"))
      // Simulates a block stored before the limits existed: the file is replaced, not re-checked.
      const long = ASK(chars(LIMITS.question + 40))
      new Store(fixture.root).writeBlock("old", "ask", long)
      expect(fixture.hub.getPage("old").blocks[0]?.mdx).toBe(long)
      expect(fixture.hub.view("old").blocks[0]?.kind).toBe("Ask")
    } finally {
      fixture.cleanup()
    }
  })
})
