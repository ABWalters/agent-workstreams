// Your own answer to a question: the field, up to 4 pictures and dictation. The composer's Send
// takes them with the other drafts.
import { answerKey, type BlockView } from "@threadwrangler/contract"
import { assetsUrl, insertAt } from "@threadwrangler/core"
import { useMemo, useRef, useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { DictationStrip } from "../composer/DictationStrip.tsx"
import { RecordingBar } from "../composer/RecordingBar.tsx"
import { Thumbs } from "../composer/Thumbs.tsx"
import { useDictation } from "../composer/useDictation.ts"
import { choosePicture } from "../native/pictures.ts"
import { useHub } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color, pt } from "../ui/theme.ts"
import { styles as ask } from "./ask-styles.ts"
import { usePage } from "./context.ts"

type Props = { block: BlockView; question?: string; text: string; autoFocus: boolean }

export function OwnAnswer({ block, question, text, autoFocus }: Props) {
  const { page, snapshot, origin } = usePage()
  const key = answerKey(block.id, question)
  const images = snapshot.drafts.answers[key]?.images ?? []
  const pictures = useMemo(() => page.answerPictures(block, question), [page, block, question])
  const state = snapshot.uploads[key]
  const caret = useRef<{ start: number; end: number } | null>(null)
  // The text before the last dictation, while it can still be taken out.
  const [undo, setUndo] = useState<string | null>(null)
  const now = useRef(text)
  now.current = text
  const into = useDictation((words) => {
    const before = now.current
    const at = caret.current ?? { start: before.length, end: before.length }
    const result = insertAt(before, at.start, at.end, words)
    caret.current = { start: result.caret, end: result.caret }
    setUndo(before)
    page.setText(block, result.value, question)
  })
  const recording = into.state.phase === "recording"
  return (
    <View style={styles.all}>
      <DictationStrip
        into={into}
        onUndo={
          undo === null
            ? null
            : () => {
                page.setText(block, undo, question)
                setUndo(null)
              }
        }
      />
      <TextInput
        accessibilityLabel="Your own answer"
        placeholder="Type your own answer…"
        placeholderTextColor={color.mutedForeground}
        autoFocus={autoFocus}
        multiline
        value={text}
        onChangeText={(value) => {
          setUndo(null)
          page.setText(block, value, question)
        }}
        onSelectionChange={(e) => {
          caret.current = e.nativeEvent.selection
        }}
        onFocus={() => page.setTyping(true)}
        onBlur={() => page.setTyping(false)}
        style={ask.field}
      />
      <Thumbs
        reply={pictures}
        images={images}
        uploads={state?.uploads ?? []}
        base={assetsUrl(origin, page.thread)}
      />
      {!!state?.problem && (
        <T accessibilityLiveRegion="polite" style={styles.error}>
          {state.problem}
        </T>
      )}
      {recording ? (
        // The composer's Send sends answers, so a recording here only becomes text.
        <RecordingBar into={into} keep />
      ) : (
        <View style={styles.tools}>
          <Tool
            icon="photo"
            label="Attach an image"
            onPress={() => choosePicture(pictures.addPicture)}
          />
          <Tool
            icon="mic"
            label="Dictate"
            disabled={into.state.phase === "transcribing"}
            onPress={into.toggle}
          />
        </View>
      )}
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
      <Icon name={props.icon} size={20} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  tools: { flexDirection: "row" },
  tool: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  error: { fontSize: pt(13), color: color.destructive },
})
