// The page from its title down: status, the Sent or Finished card, and the blocks. Blocks that need
// nothing fold away while a send waits and on a finished page.
import { displayStatus, sentPhase } from "@threadwrangler/contract"
import {
  clock,
  foldSegments,
  type PageSnapshot,
  pendingCount,
  unmentioned,
} from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Pill, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { FileRows } from "./FileRows.tsx"
import { MarkedBlock } from "./Marked.tsx"
import { RemovedLine } from "./Removed.tsx"
import { Receipt, SentCard } from "./Sent.tsx"
import { type } from "./text.ts"
import { WorkHead } from "./Work.tsx"

type Props = {
  snapshot: PageSnapshot
  // Where a block starts, for a jump to it.
  onPlace: (id: string, y: number, parent?: string) => void
  onArchive: (id: string) => void
}

export function PageBody({ snapshot, onPlace, onArchive }: Props) {
  const { view, blocks, sends, problems, jump } = snapshot
  const [open, setOpen] = useState(false)
  const newest = sends.at(-1)?.id
  // A new send folds the page again; a jump opens it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new send
  useEffect(() => setOpen(false), [newest])
  useEffect(() => {
    if (jump) setOpen(true)
  }, [jump])
  if (!view) return null
  const { thread, session } = view
  const finished = thread.state === "finished"
  const phase = sentPhase(sends)
  const waiting = phase === "hold" || phase === "waiting"
  // A send on its way has handed the turn over, before the hub says so.
  const handed = waiting && view.turn.turn === "you" && !sends.some((s) => s.unsent)
  const status = displayStatus(
    thread.state,
    handed ? { turn: "agent", since: sends.at(-1)?.at ?? null } : view.turn,
  )
  const receipt = sends.find((s) => s.ackedAt)
  const segments = foldSegments(
    blocks.filter((b) => b.id !== "finished"),
    (b) => !finished && (pendingCount(b) > 0 || !!b.work),
  )
  const otherFiles = unmentioned(view.blocks, view.files ?? [])
  const removed = Object.values(snapshot.changes.marks).filter((m) => m.kind === "removed")
  // Removed blocks share a line after the block they followed; null is the top of the page.
  const removedAfter = (after: string | null) => {
    const known = new Set(blocks.map((b) => b.id))
    const marks = finished
      ? []
      : removed.filter((m) => (m.after && known.has(m.after) ? m.after : null) === after)
    if (marks.length === 0) return null
    return (
      <View
        onLayout={(e) => {
          for (const m of marks) onPlace(m.id, e.nativeEvent.layout.y, after ?? "")
        }}
      >
        <RemovedLine marks={marks} />
      </View>
    )
  }
  const last = view.archives.at(-1)
  const earlier = last && (
    <Pressable accessibilityRole="button" onPress={() => onArchive(last.id)} style={styles.earlier}>
      <T style={[type.caption, type.muted]}>Earlier version ({last.blocks} blocks) ›</T>
    </Pressable>
  )
  // Neighbouring work rows are one list, with its head over the first.
  const running = (i: number) => {
    let n = 0
    while (blocks[i + n]?.work) n++
    return blocks[i]?.work && !blocks[i - 1]?.work ? n : 0
  }
  const draw = (list: typeof blocks) =>
    list.map((block) => (
      <View
        key={block.id}
        style={block.work && blocks[blocks.indexOf(block) - 1]?.work ? null : styles.block}
        onLayout={(e) => onPlace(block.id, e.nativeEvent.layout.y)}
      >
        {running(blocks.indexOf(block)) > 0 && (
          <WorkHead count={running(blocks.indexOf(block))} stopped={view.stopped} />
        )}
        <MarkedBlock
          block={block}
          {...(problems.blocks[block.id] ? { error: problems.blocks[block.id] } : {})}
        />
        {removedAfter(block.id)}
      </View>
    ))
  return (
    <>
      <View style={styles.status}>
        {!finished && (
          <Pill
            text={status.since ? `${status.label} · ${clock(status.since)}` : status.label}
            ink={status.kind === "needs" ? color.agentInk : color.foreground}
          />
        )}
        {!finished && snapshot.changes.newPage && <Pill text="New page" ink={color.agentInk} />}
        {session && (
          <T numberOfLines={1} style={[type.caption, type.muted, styles.session]}>
            {session.title} · {session.project}
          </T>
        )}
      </View>
      <T accessibilityRole="header" style={type.title}>
        {thread.title}
      </T>
      {!finished && !!thread.summary && (
        <T style={[type.lede, type.muted, styles.summary]}>{thread.summary}</T>
      )}
      {!finished && view.undelivered.length > 0 && (
        <T style={[type.small, type.muted, styles.summary]}>
          Not delivered. Your items are kept on this page.
        </T>
      )}
      {!finished && earlier}
      <View style={styles.cards}>
        {!finished && phase && phase !== "receipt" && (
          <SentCard sends={sends} blocks={view.blocks} phase={phase} />
        )}
        {!finished && phase === "receipt" && receipt && <Receipt send={receipt} />}
        {finished && (
          <View style={styles.finished}>
            <T style={type.title}>Finished.</T>
            {!!thread.summary && <T style={type.body}>{thread.summary}</T>}
          </View>
        )}
      </View>
      {/* A removed block at the top has no block to sit under. */}
      <View onLayout={(e) => onPlace("", e.nativeEvent.layout.y)}>{removedAfter(null)}</View>
      {/* Every block is a child of one list, so its place is measured from the same top. */}
      {segments.map((run) =>
        run.fold && (waiting || finished) && !open ? (
          <Pressable
            key={run.blocks[0]?.id}
            accessibilityRole="button"
            onPress={() => setOpen(true)}
            style={styles.fold}
          >
            <T style={[type.small, type.muted]}>
              Show {finished ? "the page" : "the page as you sent it"} · {run.blocks.length}{" "}
              {run.blocks.length === 1 ? "block" : "blocks"}
            </T>
          </Pressable>
        ) : (
          draw(run.blocks)
        ),
      )}
      {finished && earlier}
      {otherFiles.length > 0 && (
        <View style={styles.block}>
          <T accessibilityRole="header" style={type.strong}>
            Other files
          </T>
          <FileRows files={otherFiles} />
        </View>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  status: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  session: { flex: 1 },
  summary: { marginTop: 8 },
  block: { marginTop: 24 },
  cards: { marginTop: 20, marginBottom: 4 },
  finished: { padding: 20, gap: 8, borderRadius: 18, backgroundColor: "#eef6f1" },
  earlier: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  fold: {
    alignSelf: "center",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 16,
    marginVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.border,
  },
})
