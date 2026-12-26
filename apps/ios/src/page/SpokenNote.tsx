// A spoken comment under what it is about, until its words arrive. It keeps its recording until
// then, or until it is removed.
import type { BlockView } from "@threadwrangler/contract"
import { clockText, type VoiceNote, voiceView } from "@threadwrangler/core"
import { useSyncExternalStore } from "react"
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native"
import { useHub } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

// `block` is what it is on, gone if the page has since dropped it.
export function SpokenNote({ note, block }: { note: VoiceNote; block?: BlockView }) {
  const { page } = usePage()
  const { notes } = useHub().reply(page.thread)
  const { recording, place } = note
  const state = useSyncExternalStore(recording.subscribe, recording.getSnapshot)
  const clip = recording.hasClip()
  const { line } = voiceView({ ...state, clip, undo: false, noKey: false }, "add")
  const failed = state.phase === "failed" || state.phase === "offline"
  return (
    <View style={styles.all} accessibilityLiveRegion="polite">
      <T style={type.caption}>
        <T style={[type.caption, type.bold]}>You</T>
        <T style={[type.caption, type.muted]}> Pending</T>
      </T>
      {!!place.text && <T style={type.body}>{place.text}</T>}
      {failed ? (
        <>
          <T style={[type.small, state.phase === "failed" && styles.bad]}>
            {line?.words ?? state.message}
          </T>
          <View style={styles.actions}>
            {clip && <Action label="Try again" onPress={recording.retry} />}
            {block && (
              <Action
                label="Type it"
                onPress={() => page.comments.start(block, place.quote, place.anchor, place.replyTo)}
              />
            )}
            <Action label="Remove" onPress={() => notes.remove(note.id)} />
          </View>
        </>
      ) : (
        <View style={styles.writing}>
          <ActivityIndicator size="small" />
          <T style={[type.small, type.muted, styles.grow]}>Writing it down…</T>
          <T style={[type.caption, type.muted]}>{clockText(state.seconds)}</T>
          <Action label="Remove" onPress={() => notes.remove(note.id)} />
        </View>
      )}
    </View>
  )
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <T style={[type.small, type.bold]}>{label}</T>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  all: {
    marginVertical: 6,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: color.borderStrong,
    gap: 3,
  },
  writing: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
  grow: { flex: 1 },
  actions: { flexDirection: "row", gap: 20 },
  action: { minHeight: 40, justifyContent: "center" },
  bad: { color: color.destructive },
})
