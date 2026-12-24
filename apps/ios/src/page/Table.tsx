// A table with columns as wide as their longest cell, within limits. A wide one scrolls sideways.
import type { Align, TreeNode } from "@status-hub/contract"
import { ScrollView, StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { Inline } from "./Inline.tsx"
import { type } from "./text.ts"

const MIN = 64
const MAX = 240
// The average width of a character of the small text, and a cell's right padding.
const CHAR = 8
const PAD = 14

const length = (node: TreeNode): number =>
  typeof node.value === "string"
    ? node.value.length
    : (node.children ?? []).reduce((sum, c) => sum + length(c), 0)

export function Table({ node }: { node: TreeNode }) {
  const rows = node.children ?? []
  const align = (node.align as Align[] | undefined) ?? []
  const widths = (rows[0]?.children ?? []).map((_, column) => {
    const longest = Math.max(...rows.map((r) => length(r.children?.[column] ?? { type: "text" })))
    return Math.min(MAX, Math.max(MIN, longest * CHAR + PAD))
  })
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator style={styles.table}>
      <View>
        {rows.map((row, r) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a row's place is what it is
          <View key={r} style={styles.row}>
            {(row.children ?? []).map((cell, c) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a cell's place is what it is
              <View key={c} style={[styles.cell, { width: widths[c] ?? MIN }]}>
                <T
                  selectable
                  style={[type.small, r === 0 && type.bold, { textAlign: align[c] ?? "left" }]}
                >
                  <Inline nodes={cell.children ?? []} />
                </T>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  table: { marginVertical: 8, flexGrow: 0 },
  row: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  cell: { paddingVertical: 8, paddingRight: PAD },
})
