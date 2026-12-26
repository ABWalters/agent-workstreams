// Your own server: one address. The app asks the address which kind of server it is.
import { useState } from "react"
import { StyleSheet, TextInput, View } from "react-native"
import { parseHubAddress } from "../../logic/links.ts"
import { probe } from "../../native/auth.ts"
import { T } from "../kit.tsx"
import { color, font, pt } from "../theme.ts"
import { Action, Screen, Title } from "./kit.tsx"

type Props = {
  onFound: (origin: string, kind: "hosted" | "local") => void
  onBack?: (() => void) | undefined
  // No server yet: otherwise this adds to those there are.
  first: boolean
}

export function OwnServer({ onFound, onBack, first }: Props) {
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const origin = parseHubAddress(text)
  const connect = async () => {
    if (!origin || busy) return
    setBusy(true)
    setFailed(null)
    const kind = await probe(origin)
    setBusy(false)
    if (kind) onFound(origin, kind)
    else setFailed(origin.replace(/^https:\/\//, ""))
  }
  const label = busy ? "Looking for the server" : failed ? "Try again" : "Connect"
  return (
    <Screen
      onBack={onBack}
      foot={<Action label={label} off={!origin || busy} onPress={() => void connect()} />}
    >
      {first ? (
        <Title>Where is your own server?</Title>
      ) : (
        <Title then="The others stay.">Add a server.</Title>
      )}
      <View style={styles.field}>
        <T style={styles.label}>Server address</T>
        <TextInput
          style={[styles.input, failed !== null && styles.wrong]}
          value={text}
          onChangeText={setText}
          onSubmitEditing={() => void connect()}
          placeholder="threads.example.org"
          placeholderTextColor={color.mutedForeground}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="go"
          accessibilityLabel="Server address"
        />
        {failed !== null && (
          <T accessibilityRole="alert" style={styles.error}>
            No server answered at {failed}. Check the address, and that this device is on the
            server’s network.
          </T>
        )}
      </View>
      {failed === null && (
        <View>
          <Kind
            name="On your own computer"
            note="Over your tailnet or local network. No sign-in."
          />
          <Kind name="On your own Cloudflare" note="You sign in with your email." />
        </View>
      )}
    </Screen>
  )
}

function Kind({ name, note }: { name: string; note: string }) {
  return (
    <View style={styles.kind}>
      <T style={styles.label}>{name}</T>
      <T style={styles.note}>{note}</T>
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { fontFamily: font.medium, fontSize: pt(14) },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontFamily: font.sans,
    fontSize: pt(17),
  },
  wrong: { borderColor: color.destructive },
  error: { fontSize: pt(15), color: color.destructive },
  kind: {
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  note: { fontSize: pt(15), color: color.mutedForeground },
})
