// The row that takes the tools' place while recording: discard, a live wave, stop, stop and send.
import { clockText, MAX_SECONDS } from "@threadwrangler/core"
import type { SFSymbol } from "expo-symbols"
import { Pressable, StyleSheet, View } from "react-native"
import { useReducedMotion } from "react-native-reanimated"
import { Icon, T } from "../ui/kit.tsx"
import { color, pt } from "../ui/theme.ts"
import type { Dictating } from "./useDictation.ts"

// `keep` drops "Stop and send", where there is nothing to send by itself.
export function RecordingBar(props: { into: Dictating; keep?: boolean }) {
  const { dictation, state } = props.into
  const still = useReducedMotion()
  const left = Math.max(0, Math.ceil(MAX_SECONDS - state.seconds))
  return (
    <View style={styles.all}>
      {left <= 60 && (
        <T style={styles.meta}>
          {left} s left. It stops at {clockText(MAX_SECONDS)} and turns into text.
        </T>
      )}
      <View style={styles.row}>
        <Round icon="xmark" label="Discard recording" onPress={dictation.discard} />
        <View
          style={styles.wave}
          accessible
          accessibilityLabel={`Recording ${clockText(state.seconds)}`}
        >
          {state.levels.map((level, i) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the wave
              key={i}
              style={[styles.bar, { height: 3 + (still ? 0 : level) * 25 }]}
            />
          ))}
        </View>
        <T style={styles.meta}>{clockText(state.seconds)}</T>
        <Round icon="stop.fill" label="Stop and write the text" onPress={() => dictation.stop()} />
        {!props.keep && (
          <Round icon="arrow.up" label="Stop and send" filled onPress={dictation.send} />
        )}
      </View>
    </View>
  )
}

function Round(props: { icon: SFSymbol; label: string; filled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      style={[styles.round, props.filled && styles.filled]}
    >
      <Icon name={props.icon} size={18} tint={props.filled ? color.onPrimary : color.foreground} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  all: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wave: {
    flex: 1,
    height: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
    overflow: "hidden",
  },
  bar: { width: 2, borderRadius: 1, backgroundColor: color.foreground },
  meta: { fontSize: pt(13), color: color.mutedForeground, fontVariant: ["tabular-nums"] },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.muted,
  },
  filled: { backgroundColor: color.primary },
})
