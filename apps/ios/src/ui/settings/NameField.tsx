// A server's name, kept on this device. It is saved on Return, or when the field or the page is
// left; empty goes back to the name from the address.
import { cleanName, NAME_MAX } from "@threadwrangler/core"
import { useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { Icon, T } from "../kit.tsx"
import { useServers } from "../servers.tsx"
import { color, font } from "../theme.ts"

export function NameField(props: { origin: string; given: string; device: string }) {
  const { entry, rename } = useServers()
  const shown = entry(props.origin)?.label.name ?? ""
  // Null until typed in: the field then shows what the server is called.
  const [typed, setTyped] = useState<string | null>(null)
  const commit = () => {
    if (typed === null) return
    const name = cleanName(typed)
    if (name !== props.given) rename(props.origin, name)
    setTyped(null)
  }
  // Back takes the page away without the field losing focus first.
  const latest = useRef(commit)
  latest.current = commit
  useEffect(() => () => latest.current(), [])
  const value = typed ?? shown
  return (
    <View style={styles.box}>
      <T style={styles.label}>Name</T>
      <View style={styles.field}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={setTyped}
          onBlur={commit}
          onSubmitEditing={commit}
          maxLength={NAME_MAX}
          returnKeyType="done"
          accessibilityLabel="Name"
        />
        {value !== "" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear the name"
            hitSlop={12}
            onPress={() => setTyped("")}
          >
            <Icon name="xmark.circle.fill" size={20} tint={color.neutral} />
          </Pressable>
        )}
      </View>
      <T style={styles.note}>
        Shown on this {props.device} and in its notifications. Empty goes back to the name from the
        address.
      </T>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 7 },
  label: { fontFamily: font.medium, fontSize: 14 },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 52,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: 12,
  },
  input: { flex: 1, fontFamily: font.sans, fontSize: 17, color: color.foreground },
  note: { fontSize: 13, color: color.mutedForeground },
})
