// The line above a one-row bar, and what the row becomes while a recording is made, written down or
// kept. Each place keeps its meaning: the plus becomes discard, the mic becomes stop, and Send stays
// Send.
import { clockText, type VoiceLine, type VoiceLineAct } from "@threadwrangler/core"
import { router } from "expo-router"
import type { ReactNode } from "react"
import { ActivityIndicator, Linking, Pressable, View } from "react-native"
import { useReducedMotion } from "react-native-reanimated"
import { T } from "../ui/kit.tsx"
import { Pill, Tool } from "./bar.tsx"
import { styles } from "./bar-styles.ts"
import type { Dictating } from "./useDictation.ts"

export function Line(props: {
  words: string
  bad?: boolean | undefined
  action?: { label: string; onPress: () => void } | null
}) {
  return (
    <View style={styles.line} accessibilityLiveRegion="polite">
      <T style={[styles.lineWords, props.bad && styles.bad]}>{props.words}</T>
      {props.action && (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={props.action.onPress}>
          <T style={styles.link}>{props.action.label}</T>
        </Pressable>
      )}
    </View>
  )
}

export function VoiceLineRow(props: { line: VoiceLine; onUndo?: (() => void) | undefined }) {
  const acts: Record<VoiceLineAct, { label: string; onPress: () => void } | null> = {
    undo: props.onUndo ? { label: "Undo", onPress: props.onUndo } : null,
    settings: { label: "Open Settings", onPress: () => void Linking.openSettings() },
    key: { label: "Add a key", onPress: () => router.push("/settings") },
  }
  return (
    <Line
      words={props.line.words}
      bad={props.line.bad}
      action={props.line.act ? acts[props.line.act] : null}
    />
  )
}

// The row in place of the field while there is a recording. `end` is what stays on the right.
export function VoiceRow(props: {
  into: Dictating
  mode: "recording" | "writing" | "sending" | "kept"
  end?: ReactNode
}) {
  const { dictation, state } = props.into
  const still = useReducedMotion()
  const wave = (
    <View
      style={styles.wave}
      accessibilityRole="timer"
      accessibilityLabel={`Recording ${clockText(state.seconds)}`}
    >
      {state.levels.map((level, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the wave
          key={i}
          style={[
            styles.bar,
            props.mode === "kept" && styles.oldBar,
            { height: 4 + (still ? 0 : level) * 24 },
          ]}
        />
      ))}
    </View>
  )
  if (props.mode === "writing" || props.mode === "sending") {
    return (
      <View style={styles.row}>
        {/* Stops the writing; the recording stays. */}
        <Tool grey icon="xmark" label="Stop writing it down" onPress={dictation.cancel} />
        <T style={styles.say} numberOfLines={1} accessibilityLiveRegion="polite">
          {props.mode === "sending" ? "Writing, then sending…" : "Writing it down…"}
        </T>
        {props.mode === "writing" && (
          <View style={styles.round}>
            <ActivityIndicator />
          </View>
        )}
        {props.end}
      </View>
    )
  }
  return (
    <View style={styles.row}>
      <Tool grey icon="xmark" label="Discard recording" onPress={dictation.discard} />
      {wave}
      <T style={styles.clock}>{clockText(state.seconds)}</T>
      {props.mode === "recording" ? (
        <Tool
          grey
          icon="stop.fill"
          label="Stop and write the text"
          onPress={() => dictation.stop()}
        />
      ) : (
        <Pill word="Try again" label="Try again" onPress={dictation.retry} />
      )}
      {props.end}
    </View>
  )
}
