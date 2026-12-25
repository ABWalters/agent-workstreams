// Where the hub is: first launch, and switching to another.
import { useEffect, useState } from "react"
import { Pressable, Text, TextInput, View } from "react-native"
import type { SavedHub } from "../logic/hubs.ts"
import { parseHubAddress } from "../logic/links.ts"
import { isHosted } from "../native/auth.ts"
import { knownHubs } from "../native/storage.ts"
import { styles } from "./styles.ts"

export function Setup({ onDone }: { onDone: (hub: SavedHub) => void }) {
  const [text, setText] = useState("")
  const [known, setKnown] = useState<SavedHub[]>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const origin = parseHubAddress(text)
  useEffect(() => {
    knownHubs().then(setKnown, () => {})
  }, [])
  const submit = async () => {
    if (!origin || busy) return
    setBusy(true)
    setFailed(false)
    try {
      onDone({ origin, hosted: await isHosted(origin) })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Threadwrangler</Text>
      <Text style={styles.text}>Enter the https address of your hub.</Text>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => void submit()}
        placeholder="https://hub.example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        accessibilityLabel="Hub address"
      />
      {failed && <Text style={styles.text}>Couldn’t reach that hub.</Text>}
      <Pressable
        accessibilityRole="button"
        style={[styles.button, (!origin || busy) && styles.disabled]}
        disabled={!origin || busy}
        onPress={() => void submit()}
      >
        <Text style={styles.buttonText}>Connect</Text>
      </Pressable>
      {known.map((hub) => (
        <Pressable
          key={hub.origin}
          accessibilityRole="button"
          style={styles.link}
          onPress={() => onDone(hub)}
        >
          <Text style={styles.text}>{hub.origin.replace(/^https:\/\//, "")}</Text>
        </Pressable>
      ))}
    </View>
  )
}
