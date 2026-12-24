// The Markdown blocks with a shape of their own: lists, alerts and collapsible sections.
import type { AlertKind, PageNode, TreeNode } from "@threadwrangler/contract"
import { type ReactNode, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { Inline } from "./Inline.tsx"
import { type Draw, Nodes } from "./Node.tsx"
import { Part } from "./Part.tsx"
import { type } from "./text.ts"

export function List({ node, draw }: { node: Extract<PageNode, { type: "list" }>; draw: Draw }) {
  return (
    <View style={styles.list}>
      {node.children.map((child, i) => {
        const item = child as Extract<PageNode, { type: "listItem" }>
        const task = typeof item.checked === "boolean"
        const children = item.children as TreeNode[]
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a list keeps its order
          <Part key={i} node={child as TreeNode}>
            <View style={styles.item}>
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
          </Part>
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

export function Alert({ kind, children }: { kind: AlertKind; children: ReactNode }) {
  const spec = ALERTS[kind] ?? ALERTS.note
  return (
    <View style={[styles.alert, { backgroundColor: spec.tint }]}>
      <View style={[styles.alertBar, { backgroundColor: spec.bar }]} />
      <T style={[type.small, type.bold]}>{spec.title}</T>
      {children}
    </View>
  )
}

export function Details({ node, draw }: { node: TreeNode; draw: Draw }) {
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
  alert: {
    marginVertical: 8,
    padding: 12,
    paddingLeft: 20,
    borderRadius: 8,
  },
  // A bar inside the box, not a border: a border on a rounded box bends into a crescent.
  alertBar: { position: "absolute", top: 10, bottom: 10, left: 8, width: 4, borderRadius: 2 },
  details: {
    marginVertical: 6,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  summary: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
})
