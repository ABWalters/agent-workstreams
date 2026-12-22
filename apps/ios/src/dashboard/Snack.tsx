// The core's notices, one at a time, with Undo.
import { NOTICE_MS } from "@status-hub/core"
import { useEffect } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"

export function Snack() {
  const hub = useHub()
  const notice = useStore(hub.notices)[0]
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => hub.notices.dismiss(notice.id), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, hub])
  if (!notice) return null
  return (
    <View style={styles.snack} accessibilityRole="alert">
      <T style={styles.text}>{notice.text}</T>
      {notice.action && (
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={() => {
            notice.action?.run()
            hub.notices.dismiss(notice.id)
          }}
        >
          <T style={[styles.text, styles.action]}>{notice.action.label}</T>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  snack: {
    flexDirection: "row",
    gap: 16,
    alignSelf: "center",
    marginBottom: 8,
    marginHorizontal: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: color.primary,
  },
  text: { color: color.onPrimary, flexShrink: 1 },
  action: { fontFamily: font.bold },
})
