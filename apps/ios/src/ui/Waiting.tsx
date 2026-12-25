// What holds the space of a picture or preview on its way, or says that it did not arrive.
import { useEffect, useState } from "react"
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native"
import { type } from "../page/text.ts"
import { T } from "./kit.tsx"
import { color } from "./theme.ts"

// A quick one shows no spinner.
const AFTER_MS = 300

export function Waiting() {
  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), AFTER_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View style={styles.over} pointerEvents="none">
      {late && <ActivityIndicator size="small" color={color.mutedForeground} />}
    </View>
  )
}

export function Failed({ onRetry, what = "picture" }: { onRetry: () => void; what?: string }) {
  return (
    <View style={styles.over}>
      <T style={[type.small, type.muted]}>Couldn't load this {what}.</T>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
        <T style={[type.small, type.bold]}>Try again</T>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  over: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  retry: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
})
