// First launch: where the hub is.
import { useState } from "react"
import { Pressable, Text, TextInput, View } from "react-native"
import { parseHubAddress } from "../logic/links.ts"
import { styles } from "./styles.ts"

export function Setup({ onDone }: { onDone: (origin: string) => void }) {
  const [text, setText] = useState("")
  const origin = parseHubAddress(text)
  const submit = () => origin && onDone(origin)
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Threadwrangler</Text>
      <Text style={styles.text}>Enter the https address of your hub.</Text>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        placeholder="https://hub.example.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        accessibilityLabel="Hub address"
      />
      <Pressable
        accessibilityRole="button"
        style={[styles.button, !origin && styles.disabled]}
        disabled={!origin}
        onPress={submit}
      >
        <Text style={styles.buttonText}>Connect</Text>
      </Pressable>
    </View>
  )
}
