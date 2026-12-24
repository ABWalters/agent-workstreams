// A part the native page does not draw: it says what, and opens the web page, which does.
import { Pressable, StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

export function OpenWeb({ what, about }: { what: string; about?: string | undefined }) {
  const { web } = usePage()
  return (
    <View style={styles.card}>
      <T style={[type.small, type.muted]}>{what}</T>
      {about ? <T style={type.strong}>{about}</T> : null}
      <Pressable accessibilityRole="button" onPress={web} style={styles.button}>
        <T style={styles.label}>Open web version</T>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    marginVertical: 6,
    padding: 16,
    gap: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.border,
  },
  button: {
    alignSelf: "flex-start",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
  label: { fontFamily: font.bold, fontSize: 14 },
})
