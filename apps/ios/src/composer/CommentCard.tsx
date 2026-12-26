// The comment box for the page: a card on the keyboard with an arrow up at what it is about. The
// page shows the comments and highlight; the text, pictures and voice are here, over the core.
import { type Reply, voiceKeys } from "@threadwrangler/core"
import { type ComponentRef, useEffect, useRef, useState } from "react"
import { StyleSheet, TextInput, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Glass, T } from "../ui/kit.tsx"
import { color, pt } from "../ui/theme.ts"
import { AddPicture, Mic, Pill, Tool } from "./bar.tsx"
import { styles as bar } from "./bar-styles.ts"
import { Thumbs } from "./Thumbs.tsx"
import { useDictation } from "./useDictation.ts"
import { Line, VoiceLineRow, VoiceRow } from "./voice-row.tsx"

const MARGIN = 8
const ARROW = 14

// Rendered with `key={box.key}`: a new target is a new field, which takes the keyboard.
export function CommentCard({ reply, assets }: { reply: Reply; assets: string }) {
  const { card } = reply
  const { hosted } = useHub()
  const state = useStore(card)
  const [width, setWidth] = useState(0)
  const field = useRef<ComponentRef<typeof TextInput>>(null)
  const caret = useRef<{ start: number; end: number } | null>(null)
  const [first] = useState(() => state.box?.key ?? "")
  const into = useDictation(voiceKeys.comment(reply.thread, first), (words, send) => {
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
  const voice = into.view(state.undo !== null, "add")
  const tip = Math.min(Math.max(box.arrow * width, 30), Math.max(30, width - 30))
  const word = box.action === "Save" ? "Save" : "Add"
  const add = (off: boolean, press: () => void) => (
    <Pill word={word} label={box.action} off={off} onPress={press} />
  )
  // Add while speaking: the comment waits on the page, or in the box where the page is the web's.
  const addSpoken = () => {
    if (!reply.addSpoken()) into.dictation.send()
  }
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.all}>
      <View style={[styles.arrow, { left: tip - ARROW / 2 }]} />
      <Glass style={[bar.card, styles.card]}>
        <View style={styles.head}>
          <T style={styles.quote} numberOfLines={1}>
            {box.quote ? `“${box.quote}”` : box.placeholder.replace("…", "")}
          </T>
          {voice.mode === "idle" && (
            <Tool icon="xmark" label="Close the comment box" onPress={card.cancel} />
          )}
        </View>
        {voice.line && <VoiceLineRow line={voice.line} onUndo={card.undoDictation} />}
        {!!state.problem && <Line words={state.problem} bad />}
        <Thumbs reply={card} images={state.images} uploads={state.uploads} base={assets} />
        {voice.mode !== "idle" ? (
          <VoiceRow
            into={into}
            mode={voice.mode}
            end={
              voice.mode === "recording"
                ? add(false, addSpoken)
                : voice.mode === "kept"
                  ? null
                  : add(true, card.add)
            }
          />
        ) : (
          <View style={bar.row}>
            {!hosted && (
              <AddPicture
                count={state.images.length + state.uploads.length}
                add={card.addPicture}
              />
            )}
            <TextInput
              ref={field}
              autoFocus
              style={bar.field}
              value={state.text}
              onChangeText={card.type}
              onSelectionChange={(e) => {
                caret.current = e.nativeEvent.selection
              }}
              placeholder="Your comment…"
              placeholderTextColor={color.mutedForeground}
              accessibilityLabel={box.placeholder}
              multiline
            />
            {!hosted && <Mic into={into} mic={voice.mic} />}
            {add(!card.ready(), card.add)}
          </View>
        )}
      </Glass>
    </View>
  )
}

const styles = StyleSheet.create({
  all: { paddingTop: ARROW / 2, paddingHorizontal: MARGIN },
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
  card: { marginHorizontal: 0, marginTop: MARGIN + 1, marginBottom: MARGIN },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: 12, minHeight: 32 },
  quote: { flex: 1, fontSize: pt(13.5), color: color.mutedForeground },
})
