// Recording, turning it into text, and the ways it can go wrong.
import { clockText, MAX_SECONDS } from "@status-hub/core"
import { Pressable, StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import type { Dictating } from "./useDictation.ts"

type Props = { into: Dictating; onUndo: (() => void) | null }

export function DictationStrip({ into: { dictation, state }, onUndo }: Props) {
  const { phase } = state
  if (phase === "idle" && !onUndo && !state.notice) return null
  const failed = phase === "failed" || phase === "offline"
  const words = {
    recording: `Recording ${clockText(state.seconds)} · tap ■ to finish, up to ${clockText(MAX_SECONDS)}`,
    transcribing: `Turning ${clockText(state.seconds)} of audio into text…`,
    offline: "Can't reach the hub. The recording is kept.",
    failed: `Couldn't turn this into text. ${state.message ?? ""}`,
    blocked: state.message ?? "",
    idle: state.notice
      ? `${state.notice} The text is in the box.`
      : "Dictated. Check it, then send.",
  }[phase]
  return (
    <View style={styles.strip} accessibilityLiveRegion="polite">
      {phase === "recording" && (
        <View style={styles.wave} importantForAccessibility="no-hide-descendants">
          {state.levels.map((level, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the wave
            <View key={i} style={[styles.bar, { height: 3 + level * 21 }]} />
          ))}
        </View>
      )}
      <T style={[styles.words, failed && styles.failed]}>{words}</T>
      <View style={styles.actions}>
        {phase === "recording" && <Link label="Discard" onPress={dictation.discard} />}
        {phase === "transcribing" && <Link label="Cancel" onPress={dictation.cancel} />}
        {failed && <Link label="Try again" onPress={dictation.retry} />}
        {failed && <Link label="Discard" onPress={dictation.discard} />}
        {phase === "blocked" && <Link label="Dismiss" onPress={dictation.discard} />}
        {phase === "idle" && onUndo && <Link label="Undo" onPress={onUndo} />}
      </View>
    </View>
  )
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10}>
      <T style={styles.link}>{label}</T>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  strip: { gap: 6, paddingBottom: 6 },
  wave: { flexDirection: "row", alignItems: "center", gap: 2, height: 24, overflow: "hidden" },
  bar: { width: 2, borderRadius: 1, backgroundColor: color.foreground },
  words: { fontSize: 13, color: color.mutedForeground },
  failed: { color: color.destructive },
  actions: { flexDirection: "row", gap: 18 },
  link: { fontSize: 14, fontFamily: font.bold },
})
