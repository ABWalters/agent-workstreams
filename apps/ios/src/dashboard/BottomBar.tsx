// The bottom pill (the tabs) and the round Start button.
import { HOME_TABS } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, StyleSheet, View } from "react-native"
import { Glass, Icon, T } from "../ui/kit.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { color, font, pt, shadow } from "../ui/theme.ts"

const AWAY = [
  { id: "snoozed", label: "Snoozed" },
  { id: "archived", label: "Archived" },
] as const

export function BottomBar() {
  const servers = useServers()
  const state = useServersHome()
  const canStart = servers.entries.some((e) => e.signedIn && !e.hub.hosted)
  const tabs = state.awayView ? AWAY : HOME_TABS
  const active = state.awayView ?? state.tab
  return (
    <View style={styles.bar}>
      <Glass style={styles.pill}>
        {tabs.map((tab) => (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: active === tab.id }}
            onPress={() => servers.home.navigate(`#${tab.id}`)}
            style={[styles.tab, active === tab.id && styles.on]}
          >
            <T style={[styles.label, active === tab.id && styles.onLabel]} numberOfLines={1}>
              {tab.label}
              {!state.loading && (
                <T style={styles.count}>
                  {" "}
                  {tab.id === "snoozed" || tab.id === "archived"
                    ? state[tab.id].length
                    : state.counts[tab.id]}
                </T>
              )}
            </T>
          </Pressable>
        ))}
      </Glass>
      {canStart && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a thread"
          onPress={() => router.push("/start")}
          style={styles.start}
        >
          <Icon name="square.and.pencil" size={22} tint={color.onPrimary} />
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "center", gap: 10, paddingHorizontal: 14 },
  pill: { flex: 1, maxWidth: 330, flexDirection: "row", height: 50, borderRadius: 25, padding: 4 },
  tab: { flexGrow: 1, alignItems: "center", justifyContent: "center", borderRadius: 21 },
  on: { backgroundColor: "rgba(0,0,0,0.08)" },
  label: { fontSize: pt(13), fontFamily: font.medium },
  onLabel: { fontFamily: font.bold },
  count: { fontSize: pt(13), color: color.mutedForeground },
  start: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.primary,
    ...shadow,
  },
})
