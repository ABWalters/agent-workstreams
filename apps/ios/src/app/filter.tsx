// Which server Home shows, and on it which main chats' threads.
import { lastSegment, toggleSession } from "@threadwrangler/core"
import { router } from "expo-router"
import type { ReactNode } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { Button, Icon, T } from "../ui/kit.tsx"
import { ServerBadge } from "../ui/ServerBadge.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { color, font } from "../ui/theme.ts"

const threads = (n: number) => `${n} ${n === 1 ? "thread" : "threads"}`
const needs = (n: number) => `${n} ${n === 1 ? "needs" : "need"} you`

export default function Filter() {
  const { home, entries } = useServers()
  const state = useServersHome()
  const usable = state.servers.filter((s) => s.state !== "signedOut" && s.state !== "outdated")
  // Sessions belong to one server: offered once one is chosen, or there is only one.
  const one =
    usable.find((s) => s.origin === state.server) ?? (entries.length === 1 ? usable[0] : undefined)
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.screen}
    >
      {entries.length > 1 && (
        <>
          <T accessibilityRole="header" style={styles.heading}>
            Servers
          </T>
          {usable.map((s) => (
            <Check
              key={s.origin}
              radio
              checked={state.server === s.origin}
              title={<ServerBadge server={s.origin} size="row" full />}
              count={s.needsYou}
              onPress={() => home.chooseServer(state.server === s.origin ? null : s.origin)}
            />
          ))}
        </>
      )}
      {one && one.sessions.length > 0 && (
        <>
          {entries.length > 1 && (
            <T accessibilityRole="header" style={styles.heading}>
              Sessions{" "}
              <T style={[styles.heading, styles.muted]}>
                on {entries.find((e) => e.server.origin === one.origin)?.label.name}
              </T>
            </T>
          )}
          {one.sessions.map((s) => (
            <Check
              key={s.id}
              checked={state.picked.includes(s.id)}
              title={s.title}
              note={[lastSegment(s.directory), threads(s.threadCount)].filter(Boolean).join(" · ")}
              count={s.needsYouCount}
              onPress={() => home.chooseSessions(toggleSession(state.picked, s.id))}
            />
          ))}
        </>
      )}
      <Button label={`Show ${threads(state.count)}`} onPress={() => router.back()} />
      {(state.picked.length > 0 || state.server !== null) && (
        <Button quiet label="Show everything" onPress={home.showAll} />
      )}
    </ScrollView>
  )
}

function Check(props: {
  checked: boolean
  radio?: boolean
  title: ReactNode
  note?: string
  count: number
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole={props.radio ? "radio" : "checkbox"}
      accessibilityState={{ checked: props.checked }}
      onPress={props.onPress}
      style={styles.row}
    >
      <Icon
        name={props.checked ? "checkmark.circle.fill" : "circle"}
        tint={props.checked ? color.primary : color.borderStrong}
        size={24}
      />
      <View style={styles.grow}>
        {typeof props.title === "string" ? <T numberOfLines={2}>{props.title}</T> : props.title}
        {!!props.note && <T style={styles.meta}>{props.note}</T>}
      </View>
      {props.count > 0 && <T style={styles.meta}>{needs(props.count)}</T>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 8 },
  heading: { fontFamily: font.serifMedium, fontSize: 20, marginTop: 8 },
  muted: { color: color.mutedForeground },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  grow: { flex: 1 },
  meta: { fontSize: 13, color: color.mutedForeground },
})
