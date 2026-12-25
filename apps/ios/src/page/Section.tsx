// A heading with what it holds, which closes. Closed, it keeps its open questions in sight and says
// what else is in it.
import type { TreeNode } from "@threadwrangler/contract"
import { type Section, staysOpen } from "@threadwrangler/core"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { type Draw, Heading, Nodes } from "./Node.tsx"
import { useNotes } from "./notes-context.ts"
import { Part } from "./Part.tsx"
import { type } from "./text.ts"

export function SectionView(props: { heading: TreeNode; section: Section; draw: Draw }) {
  const { heading, section, draw } = props
  const notes = useNotes()
  const folding = notes?.sections
  if (!notes || !folding) return null
  const state = folding.state(section)
  // A question still waiting on the user shows whatever is closed around it.
  const asks = (nodes: TreeNode[]): TreeNode[] =>
    nodes.flatMap((n) => (staysOpen(n, notes.block) ? [n] : asks(n.children ?? [])))
  const chevron = section.foldable && (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !state.closed }}
      accessibilityLabel={`${state.closed ? "Open" : "Collapse"} ${section.title}`}
      hitSlop={10}
      onPress={() => folding.set(section, !state.closed)}
      style={styles.chevron}
    >
      <Icon
        name={state.closed ? "chevron.right" : "chevron.down"}
        size={13}
        tint={color.mutedForeground}
      />
    </Pressable>
  )
  if (!state.closed) {
    return (
      <View>
        <Part node={heading}>
          <Heading node={heading}>{chevron}</Heading>
        </Part>
        <Nodes nodes={section.body} draw={draw} />
      </View>
    )
  }
  const comments = `${state.comments} ${state.comments === 1 ? "comment" : "comments"}`
  return (
    <View>
      <Pressable accessible={false} onPress={() => folding.set(section, false)}>
        <Heading node={heading}>{chevron}</Heading>
        <View style={styles.meta}>
          {state.updated > 0 && (
            <T style={[type.caption, styles.updated]}>● {state.updated} updated</T>
          )}
          {state.comments > 0 && <T style={[type.caption, type.muted]}>{comments}</T>}
          {state.pending > 0 && <T style={[type.caption, type.muted]}>{state.pending} pending</T>}
        </View>
      </Pressable>
      <Nodes nodes={asks(section.body)} draw={draw} />
    </View>
  )
}

const styles = StyleSheet.create({
  chevron: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  meta: { flexDirection: "row", gap: 12 },
  updated: { color: color.agentInk },
})
