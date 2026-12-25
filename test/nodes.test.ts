// The typed nodes cover what the hub stores, and a comment on a whole code block quotes its code.
import { expect, test } from "bun:test"
import { pageNode, type TreeNode } from "@threadwrangler/contract"
import { partsOf } from "@threadwrangler/core"
import { describeBlock } from "../packages/pages/src/mdx.ts"

const SOURCE = `## Title

Text with **bold**, *em*, ~~gone~~, \`code\`, a [link](https://example.com) and a note[^1].

> [!NOTE]
> Careful.

> Quoted.

- [x] one
  1. two

| a | b |
| - | - |
| 1 | 2 |

---

\`\`\`ts
const a = 1
\`\`\`

\`\`\`diff
--- a/x
+++ b/x
@@ -1 +1 @@
-a
+b
\`\`\`

\`\`\`mermaid
flowchart LR
  a --> b
\`\`\`

<details>
<summary>More</summary>

<kbd>k</kbd> and a break<br />here.

</details>

[^1]: The note.
`

test("every node the hub stores is a typed one", () => {
  const unknown: string[] = []
  const walk = (node: TreeNode) => {
    if (!pageNode(node)) unknown.push(node.type)
    node.children?.forEach(walk)
  }
  walk(describeBlock("b", SOURCE).tree)
  expect(unknown).toEqual([])
})

test("the quote of a whole code block is its code", () => {
  const parts = [...partsOf(describeBlock("b", SOURCE).tree).values()]
  expect(parts.find((p) => p.kind === "code")?.lead).toBe("const a = 1")
})
