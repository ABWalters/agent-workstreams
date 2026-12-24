import { describe, expect, test } from "bun:test"
import type { TreeNode } from "@threadwrangler/contract"
import { treeDiff } from "@threadwrangler/core"
import { describeBlock } from "@threadwrangler/pages/mdx"

const tree = (mdx: string) => describeBlock("b", mdx, { internal: true }).tree

// The diff as text: [-removed-] and {+added+}.
function marked(node: TreeNode): string {
  const inner = node.value ?? (node.children ?? []).map(marked).join("")
  if (node.type === "ins") return `{+${inner}+}`
  if (node.type === "del") return `[-${inner}-]`
  return String(inner)
}

const diff = (a: string, b: string) => {
  const d = treeDiff(tree(a), tree(b))
  return d && { text: marked(d.tree), heavy: d.heavy }
}

describe("changes shown in place", () => {
  test("words change inside a paragraph, keeping emphasis", () => {
    expect(
      diff("Gates open at **nine** on Saturday.", "Gates open at **ten** on Saturday."),
    ).toEqual({ text: "Gates open at [-nine-]{+ten+} on Saturday.", heavy: false })
  })

  test("an added list item and a changed table cell are marked where they are", () => {
    expect(
      diff(
        "- Unlock the shed\n- Test the speaker",
        "- Unlock the shed\n- Put out the sign\n- Test the speaker",
      )?.text,
    ).toContain("{+Put out the sign+}")
    const table = "| Stall | Pitch |\n| - | - |\n| Bread | 4 |"
    expect(diff(table, table.replace("4", "7"))?.text).toContain("[-4-]{+7+}")
  })

  test("a heavy rewrite is shown apart", () => {
    expect(
      diff("Everyone brings a gazebo and we carry on.", "We decide on Friday at six.")?.heavy,
    ).toBe(true)
  })

  test("a changed component or code block is not shown in place", () => {
    expect(diff("```\nold\n```", "```\nnew\n```")).toBeNull()
  })
})

test("a very long list is not paired item by item", () => {
  const list = (word: string) => ({
    type: "root",
    children: Array.from({ length: 300 }, (_, i) => ({
      type: "paragraph",
      children: [{ type: "text", value: `${word} ${i}` }],
    })),
  })
  expect(treeDiff(list("old"), list("new"))).toBeNull()
})
