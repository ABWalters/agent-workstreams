// The latest note of each thread, as the web's Activity card lists them.
import { activityRows, clock, markAllSeen } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Button, Dot, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"

const TONE = { attention: color.agent, done: color.done, neutral: color.neutral }

export default function Activity() {
  const hub = useHub()
  const state = useStore(hub.home)
  const rows = activityRows(state.all)
  const open = (id: string) => {
    router.back()
    router.push({ pathname: "/thread/[id]", params: { id } })
  }
  const seen = () =>
    void markAllSeen(hub.ports.transport, rows).then(hub.home.refresh, (error: Error) =>
      hub.notices.notify({ text: error.message }),
    )
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.screen}
    >
      {rows.length === 0 && <T style={styles.meta}>Nothing new.</T>}
      {rows.map((row) => (
        <Pressable
          key={row.id}
          accessibilityRole="button"
          onPress={() => open(row.id.split(":")[0] ?? row.id)}
          style={styles.row}
        >
          <Dot tone={TONE[row.tone]} />
          <View style={styles.grow}>
            <T style={row.unread && styles.unread}>{row.title}</T>
            <T numberOfLines={2}>{row.text}</T>
            <T style={styles.meta}>{[clock(row.at), row.changes].filter(Boolean).join(" · ")}</T>
          </View>
        </Pressable>
      ))}
      {rows.some((row) => row.unread) && <Button quiet label="Mark all seen" onPress={seen} />}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 16 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  grow: { flex: 1, gap: 2 },
  unread: { fontFamily: font.bold },
  meta: { fontSize: 13, color: color.mutedForeground },
})
