// An earlier version of the page, read only: the blocks as they were, each with its comments.
import type { ArchiveReason, ArchiveView } from "@threadwrangler/contract"
import { clock } from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { CommentEntry } from "./CommentEntry.tsx"
import { Page, usePage } from "./context.ts"
import { OldBlock } from "./Old.tsx"
import { type } from "./text.ts"

const REASON: Record<ArchiveReason, string> = {
  reset: "replaced by a new version",
  removed: "removed from the page",
  settled: "answered",
}

export function ArchiveBody({ id, onBack }: { id: string; onBack: () => void }) {
  const around = usePage()
  const { page } = around
  const [view, setView] = useState<ArchiveView | "failed" | null>(null)
  useEffect(() => {
    page.archive(id).then(setView, () => setView("failed"))
  }, [page, id])
  const sizes = view && view !== "failed" ? view.sizes : undefined
  return (
    <Page.Provider value={{ ...around, sizes }}>
      <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
        <T style={[type.small, type.bold, type.muted]}>‹ Back to the page</T>
      </Pressable>
      {view === null && <T style={[type.small, type.muted]}>Loading…</T>}
      {view === "failed" && <T style={type.small}>Could not read it. Go back and try again.</T>}
      {view && view !== "failed" && (
        <>
          <T accessibilityRole="header" style={type.title}>
            {view.thread.title}
          </T>
          <T style={[type.small, type.muted]}>
            Earlier version from {clock(view.archive.at)}, {REASON[view.archive.reason]}. Read only.
          </T>
          {view.blocks.map(({ block, comments }) => (
            <View key={block.id} style={styles.block}>
              <OldBlock block={block} />
              {comments.length > 0 && (
                <View style={styles.comments}>
                  {comments.map((c) => (
                    <CommentEntry
                      key={c.id}
                      block={block}
                      comment={{ ...c, status: "current" }}
                      replies={[]}
                      readOnly
                    />
                  ))}
                </View>
              )}
            </View>
          ))}
        </>
      )}
    </Page.Provider>
  )
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  block: { marginTop: 24 },
  comments: { marginTop: 8, borderWidth: 1, borderColor: color.border, borderRadius: 14 },
})
