// The page's reply bar, drawn by the app over the core's reply controller. One row: the plus, the
// message, the mic and the page's one action. It grows upwards when the message needs more.
import {
  type BarButton,
  composerExpanded,
  nextInQueue,
  type Reply,
  replyBar,
  replyView,
  threadKey,
  voiceKeys,
} from "@threadwrangler/core"
import type { SFSymbol } from "expo-symbols"
import { useRef, useState, useSyncExternalStore } from "react"
import { Keyboard, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Glass, T } from "../ui/kit.tsx"
import { useServersHome } from "../ui/servers.tsx"
import { AddPicture, Arrow, Lead, Mic, Pill, Slot } from "./bar.tsx"
import { styles } from "./bar-styles.ts"
import { Held } from "./Held.tsx"
import { ReplyField } from "./ReplyField.tsx"
import { Thumbs } from "./Thumbs.tsx"
import { useDictation } from "./useDictation.ts"
import { Line, VoiceLineRow, VoiceRow } from "./voice-row.tsx"

type Props = {
  reply: Reply
  // Where this thread's pictures are served.
  assets: string
  onHome: () => void
  onPage: (id: string, server?: string) => void
}

const ICON: Record<BarButton["action"], SFSymbol> = {
  answer: "arrow.down",
  send: "arrow.up",
  next: "chevron.right",
  home: "house",
}

export function NativeComposer({ reply, assets, onHome, onPage }: Props) {
  // A hosted hub takes neither pictures nor recordings yet.
  const { hosted, origin } = useHub()
  const said = useStore(reply)
  // "Next" is the app's: its queue spans every server and keeps the filter.
  const next = nextInQueue(useServersHome(), threadKey(origin, reply.thread))
  const state = said.page ? { ...said, page: { ...said.page, next } } : said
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
  const caret = useRef<{ start: number; end: number } | null>(null)
  const [focused, setFocused] = useState(false)
  const into = useDictation(voiceKeys.reply(reply.thread), (words, send) => {
    // Sending: after what was typed, then the normal Send (staged answers and pictures with it).
    const at = reply.insert(words, send ? null : caret.current)
    caret.current = { start: at, end: at }
    if (send) void reply.send()
  })
  const view = replyView(state, sender, typed || images.length > 0)
  if (!view || !state.page) return null
  const { model } = view
  const bar = replyBar(view, state.page.counts, { text: typed, pictures: images.length })
  const voice = into.view(state.undo !== null)
  const post = () => void reply.send()
  const press = (action: BarButton["action"]) => {
    if (action === "send") return post()
    Keyboard.dismiss()
    if (action === "answer") reply.answer()
    else if (action === "next" && next) onPage(next.id, next.server)
    else onHome()
  }
  const uploading = state.uploads.length > 0 || state.page.uploading
  const busy = sender.sending || state.waiting
  const off = view.disabled || (bar.primary.action === "send" && uploading)
  const { primary, also } = bar
  const action =
    primary.action === "send" && !primary.word && primary.count === null ? (
      <Arrow label={primary.label} off={off} spinning={busy} onPress={post} />
    ) : (
      <Pill
        word={primary.word}
        label={primary.label}
        count={primary.count}
        // "Next" goes on to the next question; "Answer" jumps down to them.
        icon={
          primary.action === "answer" && primary.word === "Next"
            ? "chevron.right"
            : ICON[primary.action]
        }
        tone={model.tone === "accent" ? "accent" : "ink"}
        off={model.tone === "off" || off}
        busy={primary.action === "send" && busy}
        onPress={() => press(primary.action)}
      />
    )
  // While recording or writing, only Send stands on the right.
  const end =
    voice.mode === "recording" ? (
      <Arrow label="Stop and send" onPress={into.dictation.send} />
    ) : voice.mode === "writing" ? (
      <Arrow label="Send" off />
    ) : voice.mode === "sending" ? (
      <Arrow label="Sending" spinning />
    ) : null
  const spoken = voice.mode === "recording" || voice.mode === "writing"
  // At rest the plus and the mic wait for the field to have focus, or for something to be in progress.
  const tools = composerExpanded({
    focused,
    drafted: typed || images.length > 0 || state.uploads.length > 0 || state.page.uploading,
    voice: voice.mode !== "idle",
    problem: !!(view.failed || view.error || voice.line || state.waiting),
  })
  return (
    <View style={styles.outer}>
      <Glass style={[styles.card, { marginHorizontal: 0 }]}>
        {view.failed && (
          <Line
            words={view.unread ? "Not read yet." : "Not delivered."}
            action={{
              label: view.retrying ? "Trying…" : "Retry",
              onPress: () => void reply.redeliver(),
            }}
          />
        )}
        {voice.line ? (
          <VoiceLineRow line={voice.line} onUndo={reply.undoDictation} />
        ) : (
          bar.line &&
          (bar.line.comments ? (
            <Line
              words={bar.line.words}
              action={{ label: "See comments", onPress: reply.comments }}
            />
          ) : (
            <Line words={bar.line.words} />
          ))
        )}
        {!!view.error && <Line words={view.error} bad />}
        <Held reply={reply} canAdd={model.reply} />
        <Thumbs reply={reply} images={images} uploads={state.uploads} base={assets} />
        {voice.mode !== "idle" ? (
          <>
            {spoken && typed && <Draft reply={reply} />}
            <VoiceRow into={into} mode={voice.mode} end={end} />
          </>
        ) : (
          <View style={styles.row}>
            {model.reply && (
              <Lead tools={tools} asks={bar.asks}>
                {!hosted && (
                  <AddPicture count={images.length + state.uploads.length} add={reply.addPicture} />
                )}
              </Lead>
            )}
            {model.reply ? (
              <ReplyField
                reply={reply}
                placeholder={images.length > 0 ? "Message…" : "Reply…"}
                onSelection={(selection) => {
                  caret.current = selection
                }}
                onFocusChange={setFocused}
              />
            ) : (
              <View style={{ flex: 1 }} />
            )}
            {model.reply && !hosted && (
              <Slot open={tools}>
                <Mic into={into} mic={voice.mic} />
              </Slot>
            )}
            {also && (
              <Pill
                tone="outline"
                word={also.word}
                label={also.label}
                count={also.count}
                icon={ICON[also.action]}
                busy={also.action === "send" && (busy || uploading)}
                onPress={also.action === "send" ? post : () => press("answer")}
              />
            )}
            {action}
          </View>
        )}
        {state.waiting && <Line words="Sending when the comment is written…" />}
      </Glass>
    </View>
  )
}

// What was typed stays in sight above the recording.
function Draft({ reply }: { reply: Reply }) {
  const text = useSyncExternalStore(reply.drafts.subscribe, () => reply.drafts.getSnapshot().reply)
  return (
    <T style={styles.draft} numberOfLines={3}>
      {text}
    </T>
  )
}
