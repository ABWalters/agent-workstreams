import { insertAt, uploadUrl } from "@threadwrangler/core"
import { router } from "expo-router"
import { useRef, useState } from "react"
import { Image, Pressable, StyleSheet, TextInput, View } from "react-native"
import { DictationStrip } from "../composer/DictationStrip.tsx"
import { RecordingBar } from "../composer/RecordingBar.tsx"
import { useDictation } from "../composer/useDictation.ts"
import { choosePicture } from "../native/pictures.ts"
import { useHub, useStore } from "./hub.tsx"
import { Button, Icon, T } from "./kit.tsx"
import { ServerBadge } from "./ServerBadge.tsx"
import { color, font } from "./theme.ts"

export function StartForm({ onPick, server }: { onPick: () => void; server?: string }) {
  const hub = useHub()
  const state = useStore(hub.start)
  const { chosen, ended } = state
  // The draft is the core's own store, updated as the key is pressed: it owns the text.
  const text = state.draft.text
  const caret = useRef<{ start: number; end: number } | null>(null)
  const [before, setBefore] = useState<string | null>(null)
  const type = (next: string) => {
    setBefore(null)
    hub.start.setText(next)
  }
  const into = useDictation((words, send) => {
    // The store's text, not this render's: it may have been typed in while transcribing.
    const now = hub.start.getSnapshot().draft.text
    const end = { start: now.length, end: now.length }
    const at = (!send && caret.current) || end
    setBefore(send ? null : now)
    hub.start.setText(insertAt(now, at.start, at.end, words).value)
    // Nobody chosen or a picture pending: submit does nothing and the text stays.
    if (send) void submit()
  })
  const undo = before === null ? null : () => type(before)
  const recording = into.state.phase === "recording"
  const attach = () =>
    choosePicture(({ base64, mime }) => {
      const type = mime.split("/")[1] ?? "jpeg"
      void hub.start.attach(`photo.${type === "jpeg" ? "jpg" : type}`, base64)
    })
  const submit = async () => {
    if (!(await hub.start.submit())) return
    hub.home.refresh()
    router.back()
  }
  return (
    <>
      <Pressable accessibilityRole="button" onPress={onPick} style={styles.to}>
        <T style={styles.muted}>To</T>
        <View style={styles.grow}>
          <T style={styles.bold} numberOfLines={1}>
            {chosen?.title ?? `${ended ? `${ended.title} has ended. ` : ""}Choose a session`}
          </T>
          {chosen && (
            <View style={styles.from}>
              {server && <ServerBadge server={server} size="meta" full />}
              <T style={[styles.meta, styles.rest]} numberOfLines={1}>
                {[chosen.project || "no folder", state.fromDefault && "last used"]
                  .filter(Boolean)
                  .join(" · ")}
              </T>
            </View>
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
      <DictationStrip into={into} onUndo={undo} />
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
      {recording && <RecordingBar into={into} />}
      <View style={[styles.tools, recording && styles.hidden]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Attach a picture"
          onPress={attach}
          style={styles.tool}
        >
          <Icon name="photo" size={24} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dictate"
          disabled={into.state.phase === "transcribing"}
          onPress={into.toggle}
          style={styles.tool}
        >
          <Icon name="mic" size={24} />
        </Pressable>
        <View style={styles.grow} />
        <Button
          label="Start"
          disabled={!state.canStart || into.state.sendNext}
          onPress={() => void submit()}
        />
      </View>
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
  from: { flexDirection: "row", alignItems: "center", gap: 8 },
  rest: { flexShrink: 0 },
  failed: { flexDirection: "row", gap: 16, alignItems: "center" },
  bold: { fontFamily: font.bold },
  muted: { color: color.mutedForeground },
  meta: { fontSize: 13, color: color.mutedForeground },
  field: { minHeight: 140, fontSize: 17, fontFamily: font.sans, textAlignVertical: "top" },
  images: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  error: { color: color.destructive },
  tools: { flexDirection: "row", alignItems: "center" },
  hidden: { display: "none" },
  tool: { width: 44, height: 44, justifyContent: "center" },
})
