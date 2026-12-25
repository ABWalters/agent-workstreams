// A hosted hub, not signed in.
import { useState } from "react"
import { Pressable, Text, View } from "react-native"
import { signIn } from "../native/auth.ts"
import { styles } from "./styles.ts"

type Props = { origin: string; onDone: () => void; onChange: () => Promise<void> }

export function SignIn({ origin, onDone, onChange }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      if (await signIn(origin)) onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.")
    }
    setBusy(false)
  }
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>Sign in</Text>
      <Text style={styles.text}>
        {origin.replace(/^https:\/\//, "")} emails you a code. You stay signed in for up to 90 days.
      </Text>
      {error && <Text style={styles.text}>{error}</Text>}
      <Pressable
        accessibilityRole="button"
        style={[styles.button, busy && styles.disabled]}
        disabled={busy}
        onPress={() => void start()}
      >
        <Text style={styles.buttonText}>Sign in</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={styles.link} onPress={() => void onChange()}>
        <Text style={styles.text}>Use another hub</Text>
      </Pressable>
    </View>
  )
}
