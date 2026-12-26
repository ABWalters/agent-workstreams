// The page from its title down: the Sent or Finished card and the blocks. Blocks that need nothing
// fold away while a send waits and on a finished page. The bar above says the status and session.
import { onlyNoListener, onlyUnread, sentPhase } from "@threadwrangler/contract"
import {
  finishedAt,
  finishedLine,
  foldSegments,
  type PageSnapshot,
  pendingCount,
  planView,
  unmentioned,
  workTitle,
} from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
import { NudgeButton } from "../ui/NudgeButton.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { FileRows } from "./FileRows.tsx"
import { MarkedBlock } from "./Marked.tsx"
import { Goal, PlanList, PlanStrip } from "./Plan.tsx"
import { RemovedLine } from "./Removed.tsx"
import { Receipt, SentCard } from "./Sent.tsx"
import { SpokenNote } from "./SpokenNote.tsx"
import { StatusSay } from "./StatusSay.tsx"
import { type } from "./text.ts"
import { WorkHead } from "./Work.tsx"

type Props = {
  snapshot: PageSnapshot
  // Where a block starts, for a jump to it.
  onPlace: (id: string, y: number, parent?: string) => void
}

export function PageBody({ snapshot, onPlace }: Props) {
  const { view, blocks, sends, problems, jump } = snapshot
  const [open, setOpen] = useState(false)
  const { page } = usePage()
  const spoken = useStore(useHub().reply(page.thread).notes).notes
  const newest = sends.at(-1)?.id
  // A new send folds the page again; a jump opens it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new send
  useEffect(() => setOpen(false), [newest])
  useEffect(() => {
    if (jump) setOpen(true)
  }, [jump])
  if (!view) return null
  const { thread } = view
  const finished = thread.state === "finished"
  const plan = finished ? planView(thread, { stale: null, needs: false }) : null
  const phase = sentPhase(sends)
  const waiting = phase === "hold" || phase === "waiting"
  const noListener = onlyNoListener(sends)
  // A spoken comment whose block has gone still shows, so its recording can be dealt with.
  const stray = spoken.filter(
    (n) => ![...blocks, ...(view.files ?? [])].some((b) => b.id === n.place.block),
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
  // Neighbouring work rows are one list, with its head over the first.
  const running = (i: number) => {
    let n = 0
    while (blocks[i + n]?.work) n++
    return blocks[i]?.work && !blocks[i - 1]?.work ? n : 0
  }
  const card = finished || !!(phase && (phase !== "receipt" || receipt))
  // A block that opens with a heading brings the heading's own space with it.
  const top = (block: (typeof blocks)[number]) => {
    if (card || block !== blocks[0]) return null
    return block.tree.children?.[0]?.type === "heading" ? styles.firstHeading : styles.first
  }
  const draw = (list: typeof blocks) =>
    list.map((block) => (
      <View
        key={block.id}
        style={[
          block.work && blocks[blocks.indexOf(block) - 1]?.work ? null : styles.block,
          top(block),
        ]}
        onLayout={(e) => onPlace(block.id, e.nativeEvent.layout.y)}
      >
        {running(blocks.indexOf(block)) > 0 && (
          <WorkHead
            count={running(blocks.indexOf(block))}
            stopped={view.stopped}
            titles={blocks
              .slice(blocks.indexOf(block), blocks.indexOf(block) + running(blocks.indexOf(block)))
              .map(workTitle)}
          />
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
      <T accessibilityRole="header" style={type.title}>
        {thread.title}
      </T>
      {!finished && <Goal goal={thread.goal} />}
      {!finished && (!phase || phase === "receipt") && (
        <StatusSay thread={thread} note={view.notes[0]} stale={view.stale} />
      )}
      {!finished && !view.stopped && view.stale && (
        <NudgeButton
          thread={thread.id}
          stale={view.stale}
          nudge={view.nudges.at(-1) ?? null}
          onDone={() => void page.refresh()}
        />
      )}
      {!finished && view.undelivered.length > 0 && (
        <T style={[type.small, type.muted, styles.summary]}>
          {onlyUnread(sends)
            ? "No agent has read your items yet. They are kept here."
            : noListener
              ? "No agent is listening. Your items are kept here and arrive when one subscribes."
              : "Not delivered: no session to wake. Your items are kept here."}
        </T>
      )}
      {!finished && <PlanList thread={thread} turn={view.turn} stale={view.stale} />}
      {card && (
        <View style={styles.cards}>
          {!finished && phase && phase !== "receipt" && (
            <SentCard sends={sends} blocks={view.blocks} phase={phase} />
          )}
          {!finished && phase === "receipt" && receipt && <Receipt send={receipt} />}
          {finished && (
            <View style={styles.finished}>
              <T style={type.title}>Finished.</T>
              {!!thread.summary && <T style={type.body}>{thread.summary}</T>}
              {plan && <PlanStrip plan={plan} />}
              {!!plan?.leftOpen && <T style={[type.small, type.muted]}>{plan.leftOpen}</T>}
              <T style={[type.small, type.muted]}>
                {finishedLine(thread.createdAt, finishedAt(thread, view.events), new Date())}
              </T>
            </View>
          )}
        </View>
      )}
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
      {stray.map((note) => (
        <SpokenNote key={note.id} note={note} />
      ))}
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
  summary: { marginTop: 8 },
  block: { marginTop: 24 },
  cards: { marginTop: 16, marginBottom: 4 },
  first: { marginTop: 16 },
  firstHeading: { marginTop: 2 },
  finished: { padding: 20, gap: 8, borderRadius: 18, backgroundColor: "#eef6f1" },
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
