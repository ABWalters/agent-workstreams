// The Markdown blocks of a block's tree: prose, lists, quotes, alerts, tables and footnotes. What is
// not drawn yet shows a card that opens the web page.
import { type AlertKind, type PageNode, pageNode, type TreeNode } from "@status-hub/contract"
import { type ReactNode, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { Inline, isInline } from "./Inline.tsx"
import { Table } from "./Table.tsx"
import { type } from "./text.ts"
import { OpenWeb, unbuiltName } from "./Unbuilt.tsx"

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
  return runs.map((run, i) => {
    const first = run[0] as TreeNode
    if (!isInline(first)) {
      // biome-ignore lint/suspicious/noArrayIndexKey: the tree is fixed for each version
      return <Node key={i} node={first} draw={draw} />
    }
    if (run.every((n) => n.type === "text" && !String(n.value).trim())) return null
    // biome-ignore lint/suspicious/noArrayIndexKey: as above
    return <Line key={i} nodes={run} />
  })
}

function Line({ nodes, style }: { nodes: TreeNode[]; style?: object }) {
  return (
    <T selectable style={[type.body, style]}>
      <Inline nodes={nodes} />
    </T>
  )
}

function Node({ node, draw }: { node: TreeNode; draw: Draw }): ReactNode {
  const n = pageNode(node)
  const inner = <Nodes nodes={node.children ?? []} draw={draw} />
  if (!n) return inner
  switch (n.type) {
    case "root":
    case "tableRow":
    case "tableCell":
      return inner
    case "paragraph":
      return <View style={styles.paragraph}>{inner}</View>
    case "heading":
      return (
        <View style={styles.headingBox}>
          <T
            accessibilityRole="header"
            style={n.depth <= 1 ? type.title : n.depth === 2 ? type.heading : type.strong}
          >
            <Inline nodes={n.children} />
          </T>
        </View>
      )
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
            // biome-ignore lint/suspicious/noArrayIndexKey: footnotes keep their order
            <View key={i} style={styles.item}>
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
      return draw(node) ?? <OpenWeb {...unbuiltName(node)} />
    case "codeBlock":
    case "code":
    case "diffBlock":
    case "mermaid":
    case "image":
      return <OpenWeb {...unbuiltName(node)} />
    default:
      return inner
  }
}

function List({ node, draw }: { node: Extract<PageNode, { type: "list" }>; draw: Draw }) {
  return (
    <View style={styles.list}>
      {node.children.map((child, i) => {
        const item = child as Extract<PageNode, { type: "listItem" }>
        const task = typeof item.checked === "boolean"
        const children = item.children as TreeNode[]
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a list keeps its order
          <View key={i} style={styles.item}>
            {task ? (
              <View
                accessible
                accessibilityLabel={item.checked ? "Done" : "Not done"}
                style={[styles.check, item.checked && styles.checked]}
              >
                {item.checked ? <Icon name="checkmark" size={11} tint={color.onPrimary} /> : null}
              </View>
            ) : (
              <T style={[type.body, type.muted, styles.marker]}>
                {node.ordered ? `${(node.start ?? 1) + i}.` : "•"}
              </T>
            )}
            <View style={styles.grow}>
              <Nodes nodes={item.spread ? children : children.flatMap(unwrap)} draw={draw} />
            </View>
          </View>
        )
      })}
    </View>
  )
}

// A tight list's paragraph is its line, with no space of its own.
const unwrap = (node: TreeNode) => (node.type === "paragraph" ? (node.children ?? []) : [node])

const ALERTS: Record<AlertKind, { title: string; bar: string; tint: string }> = {
  note: { title: "Note", bar: "#a8a39c", tint: color.muted },
  tip: { title: "Tip", bar: color.done, tint: "#e9f5ee" },
  important: { title: "Important", bar: color.agent, tint: "#e8ecfc" },
  warning: { title: "Warning", bar: "#c98f33", tint: "#fbf1dc" },
  caution: { title: "Caution", bar: color.destructive, tint: "#fdeceb" },
}

function Alert({ kind, children }: { kind: AlertKind; children: ReactNode }) {
  const spec = ALERTS[kind] ?? ALERTS.note
  return (
    <View style={[styles.alert, { borderLeftColor: spec.bar, backgroundColor: spec.tint }]}>
      <T style={[type.small, type.bold]}>{spec.title}</T>
      {children}
    </View>
  )
}

function Details({ node, draw }: { node: TreeNode; draw: Draw }) {
  const [open, setOpen] = useState(!!node.attributes?.some((a) => a.name === "open"))
  const all = node.children ?? []
  const isSummary = (n: TreeNode) =>
    n.name === "summary" || !!n.children?.some((c) => c.name === "summary")
  const summary = all.filter(isSummary)
  return (
    <View style={styles.details}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.summary}
      >
        <Icon name={open ? "chevron.down" : "chevron.right"} size={12} />
        <T style={[type.strong, styles.grow]}>
          <Inline nodes={summary.flatMap(summaryText)} />
        </T>
      </Pressable>
      {open && <Nodes nodes={all.filter((n) => !isSummary(n))} draw={draw} />}
    </View>
  )
}

const summaryText = (n: TreeNode): TreeNode[] =>
  n.name === "summary" ? (n.children ?? []) : (n.children ?? []).flatMap(summaryText)

const styles = StyleSheet.create({
  paragraph: { marginVertical: 6 },
  headingBox: { marginTop: 14, marginBottom: 4 },
  list: { marginVertical: 4 },
  item: { flexDirection: "row", gap: 8, marginVertical: 2 },
  marker: { minWidth: 18, textAlign: "right" },
  grow: { flex: 1 },
  check: {
    width: 16,
    height: 16,
    marginTop: 3,
    marginHorizontal: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: color.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  checked: { backgroundColor: color.agent, borderColor: color.agent },
  quote: { borderLeftWidth: 2, borderLeftColor: color.borderStrong, paddingLeft: 14 },
  alert: {
    marginVertical: 8,
    padding: 12,
    borderLeftWidth: 4,
    borderRadius: 8,
  },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.border, marginVertical: 18 },
  footnotes: {
    marginTop: 14,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  details: {
    marginVertical: 6,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  summary: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
})
