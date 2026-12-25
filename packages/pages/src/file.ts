// An attached file as the tree the viewer renders. Markdown here is any file from a repo, not the
// dialect agents write blocks in, so nothing in it is refused: raw HTML shows as text, pictures as
// their alt text, and a fence the renderer cannot take stays plain code.
import type { TreeNode } from "@threadwrangler/contract"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"
import { fenceNode } from "./code.ts"
import { type Node, resolveGfm } from "./gfm.ts"
import { renderDiagram } from "./mermaid.ts"

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\r?\n/
const NOTHING = /(?!)/

const refuse = (_at: unknown, message: string): never => {
  throw new Error(message)
}

// Blanks the frontmatter and keeps its line breaks, so line numbers stay the file's own.
const body = (source: string) => source.replace(FRONTMATTER, (found) => found.replace(/[^\n]/g, ""))

function code(node: Node, n: number) {
  const plain = { ...node, lang: null, meta: null }
  try {
    if (node.lang === "mermaid") {
      const drawn = renderDiagram(node.value ?? "")
      if (!("problem" in drawn)) {
        Object.assign(node, { type: "mermaid", svg: drawn.svg, narrow: drawn.narrow })
        return
      }
    }
    fenceNode(node as never, n, refuse)
  } catch {
    Object.assign(node, plain)
    fenceNode(node as never, n, refuse)
  }
}

export function markdownTree(source: string, id: string): TreeNode {
  const root = unified().use(remarkParse).use(remarkGfm).parse(body(source)) as unknown as Node
  let fences = 0
  const walk = (node: Node) => {
    if (node.type === "html") {
      const text = String(node.value ?? "")
      const shown = text.startsWith("<!--") ? "" : text
      Object.assign(node, { type: "text", value: shown })
    }
    if (node.type === "code") code(node, ++fences)
    for (const child of node.children ?? []) walk(child)
  }
  walk(root)
  // Raw HTML on a line of its own is a paragraph, so it takes a comment like one.
  root.children = root.children?.flatMap((c) => {
    if (c.type !== "text") return [c]
    return c.value ? [{ type: "paragraph", position: c.position, children: [c] }] : []
  })
  resolveGfm(root, id, refuse as never, NOTHING, false)
  return root as unknown as TreeNode
}

// A text or code file as one fence, numbered from line 1.
export function codeTree(source: string, path: string): TreeNode {
  const lang = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase() ?? ""
  const node: Node = { type: "code", lang: lang === "diff" || lang === "patch" ? "" : lang }
  node.value = source.replace(/\n$/, "")
  try {
    fenceNode(node as never, 1, refuse)
  } catch {
    Object.assign(node, { type: "code", lang: null, value: source })
    fenceNode(node as never, 1, refuse)
  }
  return { type: "root", children: [node as unknown as TreeNode] }
}

export function titleOf(source: string, path: string, markdown: boolean): string {
  const heading = markdown ? /^#{1,6}[ \t]+(.+?)[ \t#]*$/m.exec(body(source))?.[1] : undefined
  const name = path.split("/").at(-1) ?? path
  return (heading?.replace(/[`*_]|\[|\]\([^)]*\)/g, "").trim() || name).slice(0, 120)
}
