// Recording, turning it into text, and the ways it can go wrong.
import { clockText } from "@threadwrangler/core"
import { Pressable, StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import type { Dictating } from "./useDictation.ts"

type Props = { into: Dictating; onUndo: (() => void) | null }

export function DictationStrip({ into: { dictation, state }, onUndo }: Props) {
  const { phase } = state
  if (phase === "recording" || (phase === "idle" && !onUndo && !state.notice)) return null
  const failed = phase === "failed" || phase === "offline"
  const words = {
    recording: "",
    transcribing: `Turning ${clockText(state.seconds)} of audio into text${state.sendNext ? ", then sending" : ""}…`,
    offline: "Can't reach the server. The recording is kept.",
    failed: `Couldn't turn this into text. ${state.message ?? ""}`,
    blocked: state.message ?? "",
    idle: state.notice
      ? `${state.notice} The text is in the box.`
      : "Dictated. Check it, then send.",
  }[phase]
  return (
    <View style={styles.strip} accessibilityLiveRegion="polite">
      <T style={[styles.words, failed && styles.failed]}>{words}</T>
      <View style={styles.actions}>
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
  words: { fontSize: pt(13), color: color.mutedForeground },
  failed: { color: color.destructive },
  actions: { flexDirection: "row", gap: 18 },
  link: { fontSize: pt(14), fontFamily: font.bold },
})
