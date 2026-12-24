// A piece of a block that takes comments of its own: a tap comments on it, and its threads sit under
// it. What has its own tap (a link, a button, a field, a picture) keeps it.
import { partKey, type TreeNode } from "@status-hub/contract"
import { type ReactNode, useRef } from "react"
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native"
import { usePage } from "./context.ts"
import { Notes } from "./Notes.tsx"
import { useNotes } from "./notes-context.ts"

export function Part({ node, children }: { node: TreeNode; children: ReactNode }) {
  const notes = useNotes()
  const part = notes?.parts.get(node)
  if (!part) return children
  return (
    <View>
      <Target anchor={part.anchor} lead={part.lead}>
        {children}
      </Target>
      <Notes at={partKey(part.anchor)} anchor={part.anchor} />
    </View>
  )
}

export function Target(props: { anchor?: string; lead?: string; children: ReactNode }) {
  const notes = useNotes()
  const { page, snapshot, reveal } = usePage()
  const ref = useRef<ViewInstance>(null)
  if (!notes || notes.readOnly) return props.children
  const compose = snapshot.drafts.compose
  const at = compose ?? snapshot.open
  const chosen =
    !!at &&
    at.block === notes.block.id &&
    notes.layout.placeOf(at) === notes.layout.place(props.anchor)
  return (
    <Pressable
      // A screen reader reads what is inside, not one button around it.
      accessible={false}
      onPress={() => {
        if (ref.current) reveal(ref.current)
        page.comments.tap(notes.block, props.anchor, props.lead)
      }}
    >
      <View ref={ref} collapsable={false} style={chosen && styles.chosen}>
        {props.children}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  chosen: { backgroundColor: "rgba(74,83,196,0.08)", borderRadius: 8 },
})
