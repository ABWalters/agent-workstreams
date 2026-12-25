// The nodes of a block's tree: prose, lists, quotes, alerts, tables, footnotes, code, diffs and
// pictures.
import { pageNode, type TreeNode } from "@threadwrangler/contract"
import { type Lookup, rowsOf } from "@threadwrangler/core"
import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { CodeBlock } from "./Code.tsx"
import { Asset, Component } from "./Component.tsx"
import { usePage } from "./context.ts"
import { DiffBlock } from "./Diff.tsx"
import { FileRows } from "./FileRows.tsx"
import { Inline, isInline } from "./Inline.tsx"
import { useNotes } from "./notes-context.ts"
import { PageText } from "./PageText.tsx"
import { Part } from "./Part.tsx"
import { Diagram } from "./Picture.tsx"
import { Alert, Details, List } from "./Prose.tsx"
import { Requirements } from "./Requirements.tsx"
import { SectionView } from "./Section.tsx"
import { Table } from "./Table.tsx"
import { Timeline } from "./Timeline.tsx"
import { type } from "./text.ts"

// Draws the components that belong to the block itself (its Ask); the rest is Markdown.
export type Draw = (node: TreeNode) => ReactNode

export function Nodes({ nodes, draw }: { nodes: TreeNode[]; draw: Draw }) {
  // Text and marks side by side are one line; a block between them starts a new one.
  const runs: TreeNode[][] = []
  for (const node of nodes) {
    const last = runs.at(-1)
    if (isInline(node) && last?.[0] && isInline(last[0])) last.push(node)
    else runs.push([node])
  }
  const folding = useNotes()?.sections
  const { look } = usePage()
  // What a section holds is drawn by it, not beside it.
  const inside = new Set<TreeNode>()
  return runs.map((run, i) => {
    const first = run[0] as TreeNode
    if (inside.has(first)) return null
    const section = folding?.byHeading.get(first)
    if (section) {
      for (const node of section.body) inside.add(node)
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: the tree is fixed for each version
        <SectionView key={i} heading={first} section={section} draw={draw} />
      )
    }
    if (!isInline(first)) {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: the tree is fixed for each version
        <Part key={i} node={first}>
          <Block node={first} draw={draw} look={look} />
        </Part>
      )
    }
    if (run.every((n) => n.type === "text" && !String(n.value).trim())) return null
    // biome-ignore lint/suspicious/noArrayIndexKey: as above
    return <Line key={i} nodes={run} />
  })
}

// A paragraph or list of nothing but attached paths is their rows.
function Block({ node, draw, look }: { node: TreeNode; draw: Draw; look: Lookup }) {
  const files = rowsOf(node, look)
  return files ? <FileRows files={files} /> : <Node node={node} draw={draw} />
}

export function Heading({ node, children }: { node: TreeNode; children?: ReactNode }) {
  const { place } = usePage()
  const depth = Number(node.depth ?? 2)
  return (
    <View
      ref={node.id ? (view) => place(String(node.id), view) : undefined}
      collapsable={false}
      style={styles.headingBox}
    >
      <View accessibilityRole="header" style={styles.headingText}>
        <PageText style={depth <= 1 ? type.title : depth === 2 ? type.heading : type.strong}>
          <Inline nodes={node.children ?? []} />
        </PageText>
      </View>
      {children}
    </View>
  )
}

function Line({ nodes, style }: { nodes: TreeNode[]; style?: object }) {
  return (
    <PageText style={[type.body, style]}>
      <Inline nodes={nodes} />
    </PageText>
  )
}

function Node({ node, draw }: { node: TreeNode; draw: Draw }): ReactNode {
  const n = pageNode(node)
  const inner = <Nodes nodes={node.children ?? []} draw={draw} />
  const { place } = usePage()
  if (!n) return inner
  switch (n.type) {
    case "root":
    case "tableRow":
    case "tableCell":
      return inner
    case "paragraph":
      return <View style={styles.paragraph}>{inner}</View>
    case "heading":
      return <Heading node={node} />
    case "list":
      return <List node={n} draw={draw} />
    case "blockquote":
      return <View style={styles.quote}>{inner}</View>
    case "alert":
      return <Alert kind={n.kind}>{inner}</Alert>
    case "thematicBreak":
      return <View style={styles.rule} />
    case "table":
      return <Table node={node} />
    case "footnotes":
      return (
        <View style={styles.footnotes}>
          {n.children.map((item, i) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: footnotes keep their order
              key={i}
              ref={(view) => place(String((item as TreeNode).id), view)}
              collapsable={false}
              style={styles.item}
            >
              <T style={[type.small, type.muted, styles.marker]}>{i + 1}.</T>
              <View style={styles.grow}>
                <Nodes nodes={(item as { children?: TreeNode[] }).children ?? []} draw={draw} />
              </View>
            </View>
          ))}
        </View>
      )
    case "mdxJsxFlowElement":
    case "mdxJsxTextElement":
      if (n.name === "details") return <Details node={node} draw={draw} />
      if (n.name === "summary") return null
      if (n.name === "Notification") return inner
      return draw(node) ?? <Component node={node} draw={draw} />
    case "requirements":
      return <Requirements node={node} />
    case "timeline":
      return <Timeline node={node} />
    case "codeBlock":
      return <CodeBlock node={n} />
    case "code":
      return <Line nodes={[{ type: "inlineCode", value: n.value }]} />
    case "diffBlock":
      return <DiffBlock node={n} />
    case "mermaid":
      return <Diagram node={n} />
    case "image":
      return <Asset name={n.asset} alt={n.alt ?? undefined} />
    default:
      return inner
  }
}

const styles = StyleSheet.create({
  paragraph: { marginVertical: 6 },
  headingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    marginBottom: 4,
  },
  headingText: { flex: 1 },
  quote: { borderLeftWidth: 2, borderLeftColor: color.borderStrong, paddingLeft: 14 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.border, marginVertical: 18 },
  footnotes: {
    marginTop: 14,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  item: { flexDirection: "row", gap: 8, marginVertical: 2 },
  marker: { minWidth: 18, textAlign: "right" },
  grow: { flex: 1 },
})
