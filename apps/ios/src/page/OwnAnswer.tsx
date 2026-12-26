// Your own answer to a question: the field, up to 4 pictures and dictation. The composer's Send
// takes them with the other drafts.
import { answerKey, type BlockView } from "@threadwrangler/contract"
import { assetsUrl, insertAt, voiceKeys } from "@threadwrangler/core"
import { useEffect, useMemo, useRef, useState } from "react"
import { StyleSheet, TextInput, View } from "react-native"
import { AddPicture, Mic } from "../composer/bar.tsx"
import { styles as bar } from "../composer/bar-styles.ts"
import { Thumbs } from "../composer/Thumbs.tsx"
import { useDictation } from "../composer/useDictation.ts"
import { VoiceLineRow, VoiceRow } from "../composer/voice-row.tsx"
import { useHub } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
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
  const { hosted, reply } = useHub()
  const heard = (words: string) => {
    const before = now.current
    const at = caret.current ?? { start: before.length, end: before.length }
    const result = insertAt(before, at.start, at.end, words)
    caret.current = { start: result.caret, end: result.caret }
    setUndo(before)
    now.current = result.value
    page.setText(block, result.value, question)
  }
  const latest = useRef(heard)
  latest.current = heard
  const into = useDictation(voiceKeys.answer(page.thread, key), heard)
  useEffect(
    () => reply(page.thread).openAnswer(key, (words) => latest.current(words)),
    [reply, page.thread, key],
  )
  const voice = into.view(undo !== null)
  const undoWords = () => {
    if (undo === null) return
    page.setText(block, undo, question)
    setUndo(null)
  }
  return (
    <View style={styles.all}>
      {voice.line && <VoiceLineRow line={voice.line} onUndo={undoWords} />}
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
      {voice.mode !== "idle" ? (
        // The composer's Send sends answers, so a recording here only becomes text.
        <VoiceRow into={into} mode={voice.mode} />
      ) : (
        !hosted && (
          <View style={bar.row}>
            <AddPicture
              count={images.length + (state?.uploads.length ?? 0)}
              add={pictures.addPicture}
            />
            <Mic into={into} mic={voice.mic} />
          </View>
        )
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  all: { gap: 6 },
  error: { fontSize: pt(13), color: color.destructive },
})
