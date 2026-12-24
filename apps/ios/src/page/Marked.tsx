// A block with its change mark: a bar in the margin, a line saying New or Updated, what it said when
// it was last read, and a way to mark it unread again. Once read, a tap on the bar brings the line
// back.
import type { BlockView, TreeNode } from "@threadwrangler/contract"
import {
  clock,
  foldId,
  type Mark,
  sectionState,
  sectionsOf,
  treeDiff,
  unreadSections,
} from "@threadwrangler/core"
import { useEffect, useMemo, useRef, useState } from "react"
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { Block } from "./Block.tsx"
import { usePage } from "./context.ts"
import { OldBlock } from "./Old.tsx"
import { type } from "./text.ts"

const words = (node: TreeNode): number =>
  typeof node.value === "string"
    ? node.value.split(/\s+/).length
    : (node.children ?? []).reduce((sum, c) => sum + words(c), 0)

// A closed section that hides unread text keeps the block from being read.
function useHeld(block: BlockView, mark: Mark | undefined) {
  const { snapshot } = usePage()
  const sections = useMemo(() => sectionsOf(block.tree, block).byHeading, [block])
  const hides = useMemo(() => unreadSections(mark), [mark])
  if (!mark || mark.read) return false
  return [...sections.values()].some((section) => {
    const state = sectionState(section, {
      stored: snapshot.folds[foldId(block.id, section)],
      block,
      pending: [],
      parts: new Map(),
    })
    return state.closed && (state.updated > 0 || hides(section))
  })
}

type Props = {
  block: BlockView
  error?: string
  // A file's own mark in place of the page's; null is none.
  mark?: Mark | null
  readOnly?: boolean
}

export function MarkedBlock({ block, error, mark: own, readOnly }: Props) {
  const { page, snapshot, watch } = usePage()
  const finished = snapshot.view?.thread.state === "finished"
  const found = own === undefined ? snapshot.changes.marks[block.id] : (own ?? undefined)
  const mark = finished || block.work ? undefined : found
  const [asked, setAsked] = useState(false)
  const [diffOpen, setDiffOpen] = useState(false)
  const before = diffOpen ? mark?.before : undefined
  const diff = useMemo(() => before && treeDiff(before.tree, block.tree), [before, block.tree])
  const inline = diff && !diff.heavy ? diff.tree : undefined
  const apart = inline ? undefined : before
  const held = useHeld(block, mark)
  // A file is read by leaving its reader, not by what is on screen.
  const unread = own === undefined && !!mark && !mark.read && !held
  const ref = useRef<ViewInstance>(null)
  const count = useMemo(() => words(block.tree), [block.tree])
  useEffect(() => {
    if (unread && ref.current) return watch([block.id], ref.current, count)
  }, [unread, block.id, count, watch])
  const badge = !!mark && mark.badge !== "gone"
  const line = !!mark && (badge || asked || diffOpen)
  const word = mark?.kind === "new" ? "New" : "Updated"
  return (
    <View ref={ref} collapsable={false}>
      {mark ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${word} block: show details`}
          accessibilityState={{ expanded: line }}
          hitSlop={{ left: 8, right: 8 }}
          onPress={() => setAsked(!asked)}
          style={[styles.bar, mark.read && styles.barRead]}
        />
      ) : null}
      {line && mark ? (
        <View style={styles.line}>
          {badge && (
            <View style={[styles.badge, mark.read && styles.badgeRead]}>
              <T style={[type.caption, type.bold, !mark.read && styles.badgeText]}>{word}</T>
              {mark.read && <Icon name="checkmark" size={10} />}
            </View>
          )}
          <T style={[type.caption, type.muted]}>{clock(block.updatedAt)}</T>
          {mark.kind === "updated" && mark.before && (
            <Link
              label={diffOpen ? "Hide changes" : "Show changes"}
              onPress={() => setDiffOpen(!diffOpen)}
            />
          )}
          {mark.read && (
            <Link label="Mark unread" onPress={() => page.changes.markUnread(block.id)} />
          )}
        </View>
      ) : null}
      {apart ? (
        <View>
          <T style={[type.caption, type.bold, type.muted]}>Before</T>
          <OldBlock block={apart} />
          <T style={[type.caption, type.bold, styles.now]}>Now</T>
        </View>
      ) : null}
      <Block block={block} shownTree={inline} readOnly={readOnly} {...(error ? { error } : {})} />
      {diffOpen && mark?.since ? (
        <T style={[type.caption, type.muted]}>
          Compared with what you last read,{" "}
          {new Date(mark.since).toLocaleDateString([], { day: "numeric", month: "short" })},{" "}
          {clock(mark.since)}
        </T>
      ) : null}
    </View>
  )
}

export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10}>
      <T style={[type.caption, type.bold]}>{label}</T>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: -12,
    top: 0,
    bottom: 0,
    width: 4,
    borderRadius: 2,
    backgroundColor: color.agent,
  },
  barRead: { opacity: 0.35 },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, minHeight: 28 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: color.agent,
  },
  badgeRead: { backgroundColor: color.muted },
  badgeText: { color: color.onPrimary },
  now: { color: color.agentInk, marginTop: 8 },
})
