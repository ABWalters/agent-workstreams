// The page's reply bar, drawn by the app over the core's reply controller.
import { type Reply, replyView } from "@threadwrangler/core"
import type { SFSymbol } from "expo-symbols"
import { useRef, useState, useSyncExternalStore } from "react"
import { Keyboard, Pressable, StyleSheet, View } from "react-native"
import { composerExpanded } from "../logic/composer-layout.ts"
import { choosePicture } from "../native/pictures.ts"
import { useHub, useStore } from "../ui/hub.tsx"
import { Glass, Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { Actions } from "./Actions.tsx"
import { DictationStrip } from "./DictationStrip.tsx"
import { RecordingBar } from "./RecordingBar.tsx"
import { ReplyField } from "./ReplyField.tsx"
import { Thumbs } from "./Thumbs.tsx"
import { useDictation } from "./useDictation.ts"

type Props = {
  reply: Reply
  // Where this thread's pictures are served.
  assets: string
  onHome: () => void
  onPage: (id: string, server?: string) => void
}

export function NativeComposer({ reply, assets, onHome, onPage }: Props) {
  const state = useStore(reply)
  const sender = useStore(reply.sender)
  // Only what changes the bar: not each key.
  const typed = useSyncExternalStore(
    reply.drafts.subscribe,
    () => reply.drafts.getSnapshot().reply.trim() !== "",
  )
  const images = useSyncExternalStore(
    reply.drafts.subscribe,
    () => reply.drafts.getSnapshot().replyImages,
  )
  const [focused, setFocused] = useState(false)
  const caret = useRef<{ start: number; end: number } | null>(null)
  const into = useDictation((words, send) => {
    // Sending: after what was typed, then the normal Send (staged answers and pictures with it).
    const at = reply.insert(words, send ? null : caret.current)
    caret.current = { start: at, end: at }
    if (send) void reply.send()
  })
  const view = replyView(state, sender, typed || images.length > 0)
  if (!view) return null
  const { model } = view
  const post = () => void reply.send()
  const primary = () => {
    const { action } = model.primary
    if (action === "send") return post()
    Keyboard.dismiss()
    const next = state.page?.next
    if (action === "answer") reply.answer()
    else if (action === "next" && next) onPage(next.id, next.server)
    else onHome()
  }
  const recording = into.state.phase === "recording"
  const expanded = composerExpanded({
    reply: model.reply,
    focused,
    text: typed,
    pictures: images.length > 0 || state.uploads.length > 0,
    dictation: into.state.phase,
    error: !!view.error,
  })
  return (
    <Glass style={styles.card}>
      <DictationStrip into={into} onUndo={state.undo === null ? null : reply.undoDictation} />
      {view.failed && (
        <View style={styles.sent}>
          <T style={styles.meta}>{view.unread ? "Not read yet." : "Not delivered."}</T>
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            disabled={view.retrying}
            onPress={() => void reply.redeliver()}
          >
            <T style={styles.bold}>{view.retrying ? "Trying…" : "Retry"}</T>
          </Pressable>
        </View>
      )}
      {view.comments > 0 && (
        <Pressable accessibilityRole="button" onPress={reply.comments}>
          <T style={styles.meta}>{view.comments} pending comments ›</T>
        </Pressable>
      )}
      {/* One tree for both shapes, so the field keeps its focus as the rows change. */}
      <View style={!expanded && styles.resting}>
        {model.reply && (
          <ReplyField
            reply={reply}
            placeholder={expanded ? model.placeholder : "Reply…"}
            compact={!expanded}
            onFocusChange={setFocused}
            onSelection={(selection) => {
              caret.current = selection
            }}
          />
        )}
        <Thumbs reply={reply} images={images} uploads={state.uploads} base={assets} />
        {!!view.error && <T style={styles.error}>{view.error}</T>}
        {recording && <RecordingBar into={into} />}
        <View
          style={[
            styles.tools,
            !expanded && styles.beside,
            !model.reply && styles.alone,
            recording && styles.hidden,
          ]}
        >
          {expanded && model.reply && (
            <>
              <Tool
                icon="photo"
                label="Attach an image"
                onPress={() => choosePicture(reply.addPicture)}
              />
              <Tool
                icon="mic"
                label="Dictate"
                disabled={into.state.phase === "transcribing"}
                onPress={into.toggle}
              />
            </>
          )}
          <Actions
            model={model}
            disabled={view.disabled || into.state.sendNext}
            busy={sender.sending || state.uploads.length > 0 || into.state.sendNext}
            compact={!expanded && model.reply}
            onPrimary={primary}
            onSend={post}
            onAnswer={() => {
              Keyboard.dismiss()
              reply.answer()
            }}
          />
        </View>
      </View>
    </Glass>
  )
}

function Tool(props: { icon: SFSymbol; label: string; disabled?: boolean; onPress: () => void }) {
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
  card: { marginHorizontal: 8, marginVertical: 6, padding: 10, borderRadius: 26 },
  resting: { flexDirection: "row", alignItems: "center", gap: 6 },
  tools: { flexDirection: "row", alignItems: "center" },
  beside: { flexShrink: 1 },
  alone: { flex: 1 },
  hidden: { display: "none" },
  tool: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  sent: { flexDirection: "row", gap: 14, paddingHorizontal: 8, paddingBottom: 6 },
  meta: { fontSize: pt(13), color: color.mutedForeground },
  bold: { fontSize: pt(14), fontFamily: font.bold },
  error: { fontSize: pt(13), color: color.destructive, paddingBottom: 6 },
})
