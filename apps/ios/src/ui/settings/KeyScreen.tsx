// The OpenAI key: saved, tested, replaced or removed, never shown. The typed text is dropped as
// soon as the hub has it.
import type { VoiceKeyState } from "@threadwrangler/contract"
import type { SettingsController } from "@threadwrangler/core"
import { useState } from "react"
import { Alert, StyleSheet, TextInput, View } from "react-native"
import { Button, T } from "../kit.tsx"
import { color, font, pt } from "../theme.ts"
import { Row, Section, styles } from "./pieces.tsx"

const HEAD = {
  saved: ["A key is set.", "It is stored on the server and never shown again."],
  server: [
    "Using the server’s key.",
    "It comes from the server’s own setup, so only a change there can remove it. A key you save here is used instead.",
  ],
  none: [
    "No key yet.",
    "With a key, the microphone in the message box turns speech into text. Without one, use the keyboard’s dictation key.",
  ],
} as const

export function KeyScreen({
  voice,
  settings,
}: {
  voice: VoiceKeyState
  settings: SettingsController
}) {
  const [editing, setEditing] = useState(voice.source === "none")
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [title, note] = HEAD[voice.source]
  const run = async (send: () => Promise<string | null>, done: string, after?: () => void) => {
    setBusy(true)
    setResult(null)
    const failed = await send()
    setBusy(false)
    setResult({ ok: !failed, text: failed ?? done })
    if (!failed) after?.()
  }
  const save = () =>
    void run(
      () => settings.saveKey(text),
      "The key works and is saved.",
      () => {
        setText("")
        setEditing(false)
      },
    )
  const remove = () =>
    Alert.alert(
      "Remove the key?",
      "The server goes back to its own key, if it has one. You cannot undo this.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove key",
          style: "destructive",
          onPress: () => void run(settings.removeKey, "The key is removed."),
        },
      ],
    )
  return (
    <View style={local.screen}>
      <T accessibilityRole="header" style={local.title}>
        {title}
      </T>
      <T style={styles.meta}>{note}</T>
      {editing && (
        <TextInput
          style={local.field}
          value={text}
          onChangeText={setText}
          placeholder="Paste it here"
          accessibilityLabel="OpenAI key"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          textContentType="none"
        />
      )}
      {result && (
        <T style={result.ok ? styles.meta : local.error} accessibilityLiveRegion="polite">
          {result.text}
        </T>
      )}
      <View style={local.actions}>
        {editing ? (
          <>
            <Button label="Test and save" disabled={busy || !text.trim()} onPress={save} />
            {voice.source !== "none" && (
              <Button
                quiet
                label="Cancel"
                onPress={() => {
                  setText("")
                  setEditing(false)
                }}
              />
            )}
          </>
        ) : (
          <>
            <Button
              quiet
              label="Test key"
              disabled={busy}
              onPress={() => void run(settings.testKey, "The key works.")}
            />
            <Button
              quiet
              label={voice.source === "server" ? "Save another key" : "Replace…"}
              onPress={() => setEditing(true)}
            />
          </>
        )}
      </View>
      {voice.source === "saved" && !editing && (
        <Row danger label="Remove this key" onPress={remove} />
      )}
      <Section title="Who can change it">
        <T style={styles.meta}>
          The server has no sign-in. Anyone who can reach it on your private network can replace or
          remove the key, but nobody can read it back.
        </T>
      </Section>
    </View>
  )
}

const local = StyleSheet.create({
  screen: { gap: 12 },
  title: { fontFamily: font.serif, fontSize: pt(28) },
  field: {
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: 12,
    padding: 14,
    fontSize: pt(16),
  },
  error: { fontSize: pt(13), color: color.destructive },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
})
