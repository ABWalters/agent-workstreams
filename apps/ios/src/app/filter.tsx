// Which main chats' threads Home shows.
import { lastSegment, toggleSession } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Button, Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"

export default function Filter() {
  const hub = useHub()
  const state = useStore(hub.home)
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.screen}
    >
      {state.sessions.map((s) => {
        const checked = state.picked.includes(s.id)
        return (
          <Pressable
            key={s.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => hub.home.chooseSessions(toggleSession(state.picked, s.id))}
            style={styles.row}
          >
            <Icon
              name={checked ? "checkmark.circle.fill" : "circle"}
              tint={checked ? color.primary : color.borderStrong}
              size={24}
            />
            <View style={styles.grow}>
              <T numberOfLines={2}>{s.title}</T>
              <T style={styles.meta}>
                {lastSegment(s.directory)} · {s.threadCount}{" "}
                {s.threadCount === 1 ? "thread" : "threads"}
              </T>
            </View>
            {s.needsYouCount > 0 && <T style={styles.meta}>{s.needsYouCount} need you</T>}
          </Pressable>
        )
      })}
      <Button label={`Show ${state.count} threads`} onPress={() => router.back()} />
      {state.picked.length > 0 && (
        <Button quiet label="Show all sessions" onPress={() => hub.home.chooseSessions([])} />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  grow: { flex: 1 },
  meta: { fontSize: 13, color: color.mutedForeground },
})
