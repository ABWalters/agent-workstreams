// Spoken words whose comment box or answer closed before they arrived. Reopening it takes them;
// until then they can go into the reply or be discarded.
import { type Reply, voiceView } from "@threadwrangler/core"
import { StyleSheet, View } from "react-native"
import { useStore } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
import { color, pt } from "../ui/theme.ts"
import { Pill } from "./bar.tsx"

export function Held({ reply, canAdd }: { reply: Reply; canAdd: boolean }) {
  const { held } = useStore(reply.held)
  return held.map(({ id, label, recording, words }) => {
    const state = recording.getSnapshot()
    const clip = recording.hasClip()
    const failed = state.phase === "failed" || state.phase === "offline"
    const { line } = voiceView({ ...state, clip, undo: false, noKey: false })
    const discard = () => reply.held.discard(id)
    return (
      <View key={id} style={styles.all} accessibilityLiveRegion="polite">
        <T style={styles.label} numberOfLines={1}>
          {label}
        </T>
        <T style={styles.words}>
          {words ?? (failed ? (line?.words ?? state.message) : "Writing it down…")}
        </T>
        <View style={styles.actions}>
          <Pill tone="outline" word="Discard" label="Discard" onPress={discard} />
          {words === null && failed && clip && (
            <Pill tone="outline" word="Try again" label="Try again" onPress={recording.retry} />
          )}
          {words !== null && canAdd && (
            <Pill
              word="Add to reply"
              label="Add to reply"
              onPress={() => {
                reply.insert(words, null)
                discard()
              }}
            />
          )}
        </View>
      </View>
    )
  })
}

const styles = StyleSheet.create({
  all: { paddingHorizontal: 12, paddingVertical: 6, gap: 4 },
  label: { fontSize: pt(13), color: color.mutedForeground },
  words: { fontSize: pt(15), lineHeight: pt(21) },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 4 },
})
