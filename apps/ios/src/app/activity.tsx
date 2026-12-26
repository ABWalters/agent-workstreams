// The latest note of each thread, as the web's Activity card lists them.
import { activityRows, clock } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { markSeen } from "../dashboard/menu.ts"
import { Button, Dot, T } from "../ui/kit.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { color, font, pt } from "../ui/theme.ts"

const TONE = { attention: color.agent, done: color.done, neutral: color.neutral }

export default function Activity() {
  const servers = useServers()
  const state = useServersHome()
  const rows = activityRows(state.all.filter(state.shows))
  const open = (server: string, id: string) => {
    router.back()
    router.push({ pathname: "/thread/[id]", params: { id, server } })
  }
  const name = (origin = "") => servers.entry(origin)?.server.name
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.screen}
    >
      {rows.length === 0 && <T style={styles.meta}>Nothing new.</T>}
      {rows.map((row) => (
        <Pressable
          key={`${row.server} ${row.id}`}
          accessibilityRole="button"
          onPress={() => open(row.server ?? "", row.id.split(":")[0] ?? row.id)}
          style={styles.row}
        >
          <Dot tone={TONE[row.tone]} />
          <View style={styles.grow}>
            <T style={row.unread && styles.unread}>{row.title}</T>
            <T numberOfLines={2}>{row.text}</T>
            <T style={styles.meta}>
              {[state.named && name(row.server), clock(row.at), row.changes]
                .filter(Boolean)
                .join(" · ")}
            </T>
          </View>
        </Pressable>
      ))}
      {rows.some((row) => row.unread) && (
        <Button quiet label="Mark all seen" onPress={() => markSeen(servers, rows)} />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 16 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  grow: { flex: 1, gap: 2 },
  unread: { fontFamily: font.bold },
  meta: { fontSize: pt(13), color: color.mutedForeground },
})
