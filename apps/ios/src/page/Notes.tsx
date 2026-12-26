// The comments at one place: a count that opens them, then the comments, the pending comments and a
// way to add one more.
import { partKey } from "@threadwrangler/contract"
import { useEffect, useRef } from "react"
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { CommentEntry, PendingComment } from "./CommentEntry.tsx"
import { usePage } from "./context.ts"
import { useNotes } from "./notes-context.ts"
import { SpokenNote } from "./SpokenNote.tsx"
import { type } from "./text.ts"

// `at` is the piece's key, or null for the block itself; `anchor` is what a new comment there gets.
export function Notes({ at, anchor }: { at: string | null; anchor?: string }) {
  const notes = useNotes()
  const { page, snapshot, bring } = usePage()
  const ref = useRef<ViewInstance>(null)
  const here = snapshot.drafts.compose ?? snapshot.open
  const open = !!notes && here?.block === notes.block.id && notes.layout.placeOf(here) === at
  const jump = notes && snapshot.jump?.block === notes.block.id ? snapshot.jump.n : null
  // A pending comment was asked for: an open file scrolls to where it is.
  useEffect(() => {
    if (jump !== null && open) bring?.(ref.current)
  }, [jump, open, bring])
  const { notes: speaking } = useHub().reply(page.thread)
  const { notes: spoken } = useStore(speaking)
  if (!notes) return null
  const { block, layout, readOnly } = notes
  const pendingSpoken = spoken
    .filter((n) => n.place.block === block.id && layout.placeOf(n.place) === at)
    .map((n) => <SpokenNote key={n.id} note={n} block={block} />)
  const comments = layout.commentsAt(at)
  const fresh = layout.freshAt(at)
  const total = comments.length + fresh.length
  if (total === 0) return <>{pendingSpoken}</>
  const waiting = fresh.length + comments.flatMap(layout.repliesTo).length
  const quiet = waiting === 0 && comments.every((t) => t.status === "resolved")
  const lead = [...notes.parts.values()].find((p) => partKey(p.anchor) === at && at)?.lead
  const editing = snapshot.drafts.compose?.editing
  return (
    <View ref={ref} collapsable={false}>
      {pendingSpoken}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${total} ${total === 1 ? "comment" : "comments"}${
          waiting ? `, ${waiting} pending` : quiet ? ", resolved" : ""
        }`}
        hitSlop={8}
        onPress={() => page.comments.toggle({ block: block.id, ...(anchor ? { anchor } : {}) })}
        style={[styles.count, waiting > 0 && styles.waiting]}
      >
        <Icon name={quiet ? "checkmark" : "bubble"} size={12} tint={color.mutedForeground} />
        <T style={[type.caption, type.muted]}>{total}</T>
      </Pressable>
      {open && (
        <View style={styles.discussion}>
          {[...comments]
            .sort((a, b) => Number(a.status === "resolved") - Number(b.status === "resolved"))
            .map((comment) => (
              <CommentEntry
                key={comment.id}
                block={block}
                comment={comment}
                replies={layout.repliesTo(comment).filter((c) => c.id !== editing)}
                readOnly={readOnly}
              />
            ))}
          {fresh
            .filter((c) => c.id !== editing)
            .map((c) => (
              <PendingComment key={c.id} comment={c} stale={layout.stale(c.at)} />
            ))}
          {!readOnly && !snapshot.drafts.compose && (
            <Pressable
              accessibilityRole="button"
              onPress={() => page.comments.start(block, lead, anchor)}
              style={styles.more}
            >
              <Icon name="plus" size={12} />
              <T style={[type.small, type.bold]}>New comment</T>
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  count: {
    alignSelf: "flex-end",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.border,
  },
  waiting: { borderStyle: "dashed", borderColor: color.borderStrong, backgroundColor: color.muted },
  discussion: {
    marginVertical: 6,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: 14,
    overflow: "hidden",
  },
  more: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, padding: 12 },
})
