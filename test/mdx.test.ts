import { describe, expect, test } from "bun:test"
import { BlockError, describeBlock } from "@threadwrangler/pages/mdx"

const ask = `<Ask question="Which path?" allowText>
  <Option id="a" recommended>Do A</Option>
  <Option id="b">Do B</Option>
</Ask>
`

describe("restricted MDX", () => {
  test("accepts an Ask and returns its options", () => {
    const { kind, interactive } = describeBlock("decision", ask)
    expect(kind).toBe("Ask")
    expect(interactive).toEqual({
      type: "ask",
      question: "Which path?",
      multi: false,
      allowText: true,
      options: [
        { id: "a", label: "Do A", recommended: true },
        { id: "b", label: "Do B", recommended: false },
      ],
    })
  })

  test("rejects import and {expressions} with the block id and line", () => {
    const source = "# Progress\n\nimport x from 'y'\n"
    expect(() => describeBlock("progress", source)).toThrow(BlockError)
    try {
      describeBlock("progress", source)
    } catch (error) {
      expect((error as BlockError).block).toBe("progress")
      expect((error as BlockError).line).toBe(3)
    }
    expect(() => describeBlock("p", "Hello {1 + 1}")).toThrow(/expressions/)
  })

  test("rejects components outside the list and Finished from agents", () => {
    expect(() => describeBlock("x", "<Script>hi</Script>")).toThrow(/not an allowed component/)
    expect(() => describeBlock("x", "<Finished />")).toThrow(/finish_thread/)
  })

  test("rejects an Ask with one option, a duplicate id, or two interactive blocks", () => {
    expect(() =>
      describeBlock("x", `<Ask question="q">\n  <Option id="a">A</Option>\n</Ask>`),
    ).toThrow(/at least two/)
    expect(() =>
      describeBlock(
        "x",
        `<Ask question="q">\n  <Option id="a">A</Option>\n  <Option id="a">B</Option>\n</Ask>`,
      ),
    ).toThrow(/used twice/)
    expect(() =>
      describeBlock("x", `${ask}\n<ActionRequired label="Go">Do it</ActionRequired>`),
    ).toThrow(/one Ask, ActionRequired or Message/)
  })

  test("refuses inline SVG with script or event handlers", () => {
    expect(() => describeBlock("pic", `<Image svg="<svg onload='x()'></svg>" />`)).toThrow(
      /event handler/,
    )
  })
})
