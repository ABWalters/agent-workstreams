import { describe, expect, test } from "bun:test"
import { partsOf, requirementsOf, treeDiff } from "@threadwrangler/core"
import { BlockError, describeBlock } from "@threadwrangler/pages/mdx"
import { checkBlock } from "@threadwrangler/pages/write"

const rule = (title: string, then = "the order is *not cancelled*") => `Rule: ${title}
  Scenario: Too late
    Given packing has started
    When she confirms
    Then ${then}
    And the page says \`Too late\``
const fence = (body: string, meta = "") => `\`\`\`gherkin${meta}\n${body}\n\`\`\``
const read = (mdx: string) => {
  const tree = describeBlock("spec", mdx).tree
  return tree.children?.find((n) => n.type === "requirements") ?? tree
}

describe("a gherkin fence", () => {
  test("is read as rules, notes, scenarios and steps, with stars as bold", () => {
    const source = `Rule: Orders can be cancelled
  What counts is the confirmation.
  But the clock decides.

  Scenario: In time
    Given an order
    Then it is *cancelled*`
    const [found] = requirementsOf(read(fence(source))).rules
    expect(found?.note?.children?.[0]?.value).toBe(
      "What counts is the confirmation. But the clock decides.",
    )
    expect(found?.scenarios[0]?.outcome).toBe("It is cancelled")
    expect(found?.scenarios[0]?.steps[1]?.children?.[1]?.type).toBe("strong")
  })

  test("folds from three rules on, and counts what it holds", () => {
    const rules = (n: number) =>
      requirementsOf(read(fence(Array.from({ length: n }, (_, i) => rule(`R${i}`)).join("\n"))))
    expect(rules(2).long).toBe(false)
    expect(rules(3)).toMatchObject({ long: true, summary: "3 rules, 3 scenarios" })
  })

  test("a write that does not parse is refused with the line in the block", () => {
    const refused = (body: string, meta = "") => {
      try {
        checkBlock("spec", `Intro.\n\n${fence(body, meta)}`)
      } catch (error) {
        expect(error).toBeInstanceOf(BlockError)
        return (error as Error).message
      }
      return "accepted"
    }
    expect(refused("Rule: A\n  Scenario: B\n    Then c\n  oops")).toContain(
      'line 7: gherkin "oops"',
    )
    expect(refused("Scenario: B\n  Then c")).toContain("start with a Rule:")
    expect(refused("Rule: A\n  Scenario: B\n    Given c")).toContain(
      "line 5: gherkin a Scenario needs a Then",
    )
    expect(refused("Rule: A\n  Scenario: B\n    And c")).toContain("continues a step")
    expect(refused("Rule: A\n  Given b")).toContain("must follow a Scenario:")
    expect(refused("Rule: A")).toContain("at least one Scenario:")
    expect(refused("Feature: A")).toContain("no Feature: line")
    expect(refused("Rule: A\n  Scenario: B\n    Then c\n    | x |")).toContain("no tables")
    expect(refused(rule("A"), " title=x")).toContain("takes no options")
  })

  test("a stored fence that does not parse still loads, as code", () => {
    expect(describeBlock("spec", fence("Feature: old")).tree.children?.[0]?.type).toBe("codeBlock")
  })

  test("each line takes its own comment, named by where it sits", () => {
    const tree = describeBlock("spec", fence(rule("Cancel until packing"))).tree
    const anchors = [...partsOf(tree).values()].map((p) => p.anchor)
    expect(anchors.slice(0, 3)).toEqual([
      "part:rule:1",
      "part:scenario:1:Cancel until packing",
      "part:step:1:Too late",
    ])
    expect([...partsOf(tree).values()][4]?.lead).toBe("Then the order is not cancelled")
  })

  test("a changed keyword alone is marked, and opens its scenario", () => {
    const diff = treeDiff(read(fence(rule("A"))), read(fence(rule("A").replace("Given", "When"))))
    const [scenario] = requirementsOf(diff?.tree as never).rules[0]?.scenarios ?? []
    expect(scenario?.changed).toBe(true)
    expect(scenario?.steps[0]).toMatchObject({ kw: "When", was: "Given" })
  })

  test("a title reworded from scratch keeps both texts in the one title", () => {
    const old = `${rule("Alpha")}\n${rule("Second")}\n${rule("Third")}`
    const diff = treeDiff(read(fence(old)), read(fence(old.replace("Alpha", "Omega"))))
    const [first] = requirementsOf(diff?.tree as never).rules
    expect(JSON.stringify(first?.title)).toContain("Alpha")
    expect(JSON.stringify(first?.title)).toContain("Omega")
  })

  test("a changed step is marked in place and opens its scenario", () => {
    const diff = treeDiff(read(fence(rule("A"))), read(fence(rule("A", "the order is kept"))))
    expect(diff).not.toBeNull()
    const [scenario] = requirementsOf(diff?.tree as never).rules[0]?.scenarios ?? []
    expect(scenario?.changed).toBe(true)
    expect(scenario?.outcome).toBe("The order is kept")
  })
})
