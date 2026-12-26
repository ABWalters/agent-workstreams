// A piece of a block that takes comments of its own: a tap comments on it, and its comments sit under
// it. What has its own tap (a link, a button, a field, a picture) keeps it.
import { partKey, partWord, type TreeNode } from "@threadwrangler/contract"
import { type ReactNode, useRef } from "react"
import { Pressable, type PressableProps, StyleSheet, View, type ViewInstance } from "react-native"
import { dragged, type Point } from "../logic/press.ts"
import { T } from "../ui/kit.tsx"
import { selection } from "../ui/selection.ts"
import { color, pt } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { Notes } from "./Notes.tsx"
import { PieceAnchor, PiecePress, useNotes } from "./notes-context.ts"

export function Part({ node, children }: { node: TreeNode; children: ReactNode }) {
  const notes = useNotes()
  const part = notes?.parts.get(node)
  if (!part) return children
  return (
    <View>
      <Target anchor={part.anchor} lead={part.lead}>
        <PieceAnchor.Provider value={part.anchor}>{children}</PieceAnchor.Provider>
      </Target>
      <SpokenComment anchor={part.anchor} lead={part.lead} word={partWord(part.kind)} />
      <Notes at={partKey(part.anchor)} anchor={part.anchor} />
    </View>
  )
}

// The same, for a screen reader, which cannot tap a paragraph.
export function SpokenComment(props: { anchor?: string; lead?: string; word: string }) {
  const notes = useNotes()
  const { page, screenReader } = usePage()
  if (!screenReader || !notes || notes.readOnly) return null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Comment on this ${props.word}${props.lead ? `: ${props.lead}` : ""}`}
      onPress={() => page.comments.tap(notes.block, props.anchor, props.lead)}
      style={styles.spoken}
    >
      <T style={styles.spokenText}>Comment on this {props.word}</T>
    </Pressable>
  )
}

// How far apart a link's press and the tap around it can be.
const LINK_MS = 80

export function Target(props: { anchor?: string; lead?: string; children: ReactNode }) {
  const notes = useNotes()
  const { page, snapshot, reveal } = usePage()
  const ref = useRef<ViewInstance>(null)
  // Words were selected when the finger came down: that tap only lets go of them.
  const selecting = useRef(false)
  const from = useRef<Point | null>(null)
  if (!notes || notes.readOnly) return props.children
  const compose = snapshot.drafts.compose
  const at = compose ?? snapshot.open
  const chosen =
    !!at &&
    at.block === notes.block.id &&
    notes.layout.placeOf(at) === notes.layout.place(props.anchor)
  const press: PressableProps = {
    onPressIn: (e) => {
      selecting.current = selection.active
      from.current = e.nativeEvent
    },
    // A hold selects words; lifting the finger is then not a tap.
    onLongPress: () => {},
    onPress: (e) => {
      // Nor is the end of a drag.
      if (selecting.current || dragged(from.current, e.nativeEvent)) return
      const at = Date.now()
      // A link in the words is pressed natively, about now.
      setTimeout(() => {
        if (selection.linkAt >= at - LINK_MS) return
        if (ref.current) reveal(ref.current)
        page.comments.tap(notes.block, props.anchor, props.lead)
      }, LINK_MS)
    },
  }
  return (
    <PiecePress.Provider value={press}>
      {/* A screen reader reads what is inside, not one button around it. */}
      <Pressable accessible={false} {...press}>
        <View ref={ref} collapsable={false} style={chosen && styles.chosen}>
          {props.children}
        </View>
      </Pressable>
    </PiecePress.Provider>
  )
}

const styles = StyleSheet.create({
  spoken: { minHeight: 32, justifyContent: "center", alignSelf: "flex-start" },
  spokenText: { fontSize: pt(13), color: color.mutedForeground },
  chosen: { backgroundColor: "rgba(74,83,196,0.08)", borderRadius: 8 },
})
