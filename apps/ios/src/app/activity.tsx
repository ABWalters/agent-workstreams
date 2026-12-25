// The latest note of each thread, as the web's Activity card lists them.
import { activityRows, clock } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { markSeen } from "../dashboard/menu.ts"
import { Button, Dot, T } from "../ui/kit.tsx"
import { ServerBadge } from "../ui/ServerBadge.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { color, font } from "../ui/theme.ts"

const TONE = { attention: color.agent, done: color.done, neutral: color.neutral }

export default function Activity() {
  const servers = useServers()
  const state = useServersHome()
  const rows = activityRows(state.all)
  const open = (server: string, id: string) => {
    router.back()
    router.push({ pathname: "/thread/[id]", params: { id, server } })
  }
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
            <View style={styles.from}>
              {state.named && <ServerBadge server={row.server ?? ""} size="meta" />}
              <T style={styles.meta}>{[clock(row.at), row.changes].filter(Boolean).join(" · ")}</T>
            </View>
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
  from: { flexDirection: "row", alignItems: "center", gap: 8 },
  unread: { fontFamily: font.bold },
  meta: { fontSize: 13, color: color.mutedForeground },
})
