import { insertAt, uploadUrl, voiceKeys } from "@threadwrangler/core"
import { router } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { Image, Pressable, StyleSheet, TextInput, View } from "react-native"
import { AddPicture, Arrow, Mic } from "../composer/bar.tsx"
import { styles as bar } from "../composer/bar-styles.ts"
import { useDictation } from "../composer/useDictation.ts"
import { VoiceLineRow, VoiceRow } from "../composer/voice-row.tsx"
import type { Picture } from "../native/pictures.ts"
import { useHub, useStore } from "./hub.tsx"
import { Button, Icon, T } from "./kit.tsx"
import { color, font, pt } from "./theme.ts"

export function StartForm({ onPick, server }: { onPick: () => void; server?: string }) {
  const hub = useHub()
  const state = useStore(hub.start)
  const { chosen, ended } = state
  // The draft is the core's own store, updated as the key is pressed: it owns the text.
  const text = state.draft.text
  const caret = useRef<{ start: number; end: number } | null>(null)
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])
  const [before, setBefore] = useState<string | null>(null)
  const type = (next: string) => {
    setBefore(null)
    hub.start.setText(next)
  }
  const into = useDictation(voiceKeys.start, (words, send) => {
    // The store's text, not this render's: it may have been typed in while transcribing.
    const now = hub.start.getSnapshot().draft.text
    const end = { start: now.length, end: now.length }
    const at = (!send && caret.current) || end
    setBefore(send ? null : now)
    hub.start.setText(insertAt(now, at.start, at.end, words).value)
    // Nobody chosen or a picture pending: submit does nothing and the text stays.
    // Not once the form has been closed: the words wait in its draft.
    if (send && open.current) void submit()
  })
  const undo = before === null ? null : () => type(before)
  const addPicture = ({ base64, mime }: Picture) => {
    const type = mime.split("/")[1] ?? "jpeg"
    void hub.start.attach(`photo.${type === "jpeg" ? "jpg" : type}`, base64)
  }
  const submit = async () => {
    if (!(await hub.start.submit())) return
    hub.home.refresh()
    router.back()
  }
  const voice = into.view(before !== null)
  return (
    <>
      <Pressable accessibilityRole="button" onPress={onPick} style={styles.to}>
        <T style={styles.muted}>To</T>
        <View style={styles.grow}>
          <T style={styles.bold} numberOfLines={1}>
            {chosen?.title ?? `${ended ? `${ended.title} has ended. ` : ""}Choose a session`}
          </T>
          {chosen && (
            <T style={styles.meta}>
              {[server, chosen.project || "no folder", state.fromDefault && "last used"]
                .filter(Boolean)
                .join(" · ")}
            </T>
          )}
        </View>
        <T style={styles.bold}>Change</T>
      </Pressable>
      <TextInput
        style={styles.field}
        value={text}
        onChangeText={type}
        onSelectionChange={(e) => {
          caret.current = e.nativeEvent.selection
        }}
        placeholder="What should the agent work on?"
        accessibilityLabel="Message"
        multiline
        autoFocus
      />
      <View style={styles.images}>
        {state.images.map((name) => (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityLabel="Remove picture"
            onPress={() => hub.start.setImages(state.images.filter((n) => n !== name))}
          >
            <Image source={{ uri: uploadUrl(hub.origin, name) }} style={styles.thumb} />
          </Pressable>
        ))}
      </View>
      {state.failed.map((picture) => (
        <View key={picture.id} style={styles.failed}>
          <T style={[styles.error, styles.grow]}>A picture did not upload.</T>
          <Pressable accessibilityRole="button" onPress={() => void hub.start.retry(picture.id)}>
            <T style={styles.bold}>Retry</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => hub.start.discard(picture.id)}>
            <T style={styles.bold}>Remove</T>
          </Pressable>
        </View>
      ))}
      {!!state.error && <T style={styles.error}>{state.error}</T>}
      {voice.line && <VoiceLineRow line={voice.line} onUndo={undo ?? undefined} />}
      {voice.mode !== "idle" ? (
        <VoiceRow
          into={into}
          mode={voice.mode}
          end={
            voice.mode === "recording" ? (
              <Arrow label="Stop and start" onPress={into.dictation.send} />
            ) : voice.mode === "sending" ? (
              <Arrow label="Starting" spinning />
            ) : null
          }
        />
      ) : (
        <View style={bar.row}>
          {!hub.hosted && <AddPicture count={state.images.length} add={addPicture} />}
          <View style={styles.grow} />
          {!hub.hosted && <Mic into={into} mic={voice.mic} />}
          <Button label="Start" disabled={!state.canStart} onPress={() => void submit()} />
        </View>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  to: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
  grow: { flex: 1 },
  failed: { flexDirection: "row", gap: 16, alignItems: "center" },
  bold: { fontFamily: font.bold },
  muted: { color: color.mutedForeground },
  meta: { fontSize: pt(13), color: color.mutedForeground },
  field: { minHeight: 140, fontSize: pt(17), fontFamily: font.sans, textAlignVertical: "top" },
  images: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  error: { color: color.destructive },
})
