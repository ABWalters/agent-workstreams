// The comment box for the page: a card on the keyboard with an arrow up at what it is about. The
// page shows the comments and highlight; the text, pictures and voice are here, over the core.
import type { CommentCard as Card } from "@threadwrangler/core"
import { type ComponentRef, useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { choosePicture } from "../native/pictures.ts"
import { useHub, useStore } from "../ui/hub.tsx"
import { Glass, Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { DictationStrip } from "./DictationStrip.tsx"
import { RecordingBar } from "./RecordingBar.tsx"
import { Thumbs } from "./Thumbs.tsx"
import { useDictation } from "./useDictation.ts"

const MARGIN = 8
const ARROW = 14

// Rendered with `key={box.key}`: a new target is a new field, which takes the keyboard.
export function CommentCard({ card, assets }: { card: Card; assets: string }) {
  const state = useStore(card)
  const [width, setWidth] = useState(0)
  const field = useRef<ComponentRef<typeof TextInput>>(null)
  const caret = useRef<{ start: number; end: number } | null>(null)
  const into = useDictation((words, send) => {
    const at = card.insert(words, send ? null : caret.current)
    caret.current = { start: at, end: at }
    if (send) card.add()
  })
  useEffect(() => {
    // The web view still has the focus of the tap: ask once it has let go.
    const timer = setTimeout(() => field.current?.focus(), 50)
    return () => clearTimeout(timer)
  }, [])
  const { box } = state
  if (!box) return null
  const recording = into.state.phase === "recording"
  const tip = Math.min(Math.max(box.arrow * width, 30), Math.max(30, width - 30))
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.all}>
      <View style={[styles.arrow, { left: tip - ARROW / 2 }]} />
      <Glass style={styles.card}>
        {!!box.quote && (
          <T style={styles.quote} numberOfLines={2}>
            {box.quote}
          </T>
        )}
        <DictationStrip into={into} onUndo={state.undo === null ? null : card.undoDictation} />
        <TextInput
          ref={field}
          autoFocus
          style={styles.field}
          value={state.text}
          onChangeText={card.type}
          onSelectionChange={(e) => {
            caret.current = e.nativeEvent.selection
          }}
          placeholder={box.placeholder}
          placeholderTextColor={color.mutedForeground}
          accessibilityLabel={box.placeholder}
          multiline
        />
        <Thumbs reply={card} images={state.images} uploads={state.uploads} base={assets} />
        {!!state.problem && <T style={styles.error}>{state.problem}</T>}
        {recording && <RecordingBar into={into} />}
        <View style={[styles.tools, recording && styles.hidden]}>
          <Tool
            icon="photo"
            label="Attach an image"
            onPress={() => choosePicture(card.addPicture)}
          />
          <Tool
            icon="mic"
            label="Dictate"
            disabled={into.state.phase === "transcribing"}
            onPress={into.toggle}
          />
          <View style={styles.gap} />
          <Pressable accessibilityRole="button" onPress={card.cancel} style={styles.cancel}>
            <T style={styles.cancelWords}>Cancel</T>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={!card.ready() || into.state.sendNext}
            onPress={card.add}
            style={[styles.add, !card.ready() && styles.off]}
          >
            <T style={styles.addWords}>{box.action}</T>
          </Pressable>
        </View>
      </Glass>
    </View>
  )
}

function Tool(props: {
  icon: "photo" | "mic"
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  // A hosted hub takes neither pictures nor recordings yet.
  if (useHub().hosted) return null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      disabled={props.disabled}
      onPress={props.onPress}
      style={styles.tool}
    >
      <Icon name={props.icon} size={22} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  all: { paddingTop: ARROW / 2 },
  arrow: {
    position: "absolute",
    top: MARGIN,
    width: ARROW,
    height: ARROW,
    transform: [{ rotate: "45deg" }],
    backgroundColor: color.background,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: color.borderStrong,
  },
  card: { margin: MARGIN, marginTop: MARGIN + 1, padding: 10, borderRadius: 22 },
  quote: {
    marginHorizontal: 6,
    marginBottom: 4,
    paddingLeft: 8,
    borderLeftWidth: 2,
    borderColor: color.agent,
    fontSize: pt(14),
    color: color.mutedForeground,
  },
  field: {
    minHeight: 44,
    maxHeight: 130,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 8,
    fontSize: pt(16),
    fontFamily: font.sans,
    color: color.foreground,
  },
  tools: { flexDirection: "row", alignItems: "center" },
  hidden: { display: "none" },
  gap: { flex: 1 },
  tool: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  cancel: { height: 44, paddingHorizontal: 12, justifyContent: "center" },
  cancelWords: { fontSize: pt(15), color: color.mutedForeground },
  add: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    justifyContent: "center",
    backgroundColor: color.primary,
  },
  off: { opacity: 0.45 },
  addWords: { fontSize: pt(15), fontFamily: font.bold, color: color.onPrimary },
  error: { fontSize: pt(13), color: color.destructive, paddingBottom: 6 },
})
