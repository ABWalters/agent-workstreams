// What to show: whole servers, single sessions from any server, or both.
import { lastSegment } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { Button, Icon, T } from "../ui/kit.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { color, font, pt } from "../ui/theme.ts"

const threads = (n: number) => `${n} ${n === 1 ? "thread" : "threads"}`
const needs = (n: number) => `${n} ${n === 1 ? "needs" : "need"} you`

export default function Filter() {
  const { home } = useServers()
  const state = useServersHome()
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      style={styles.screen}
    >
      {state.serverChoices.length > 0 && (
        <>
          <T accessibilityRole="header" style={styles.heading}>
            Servers
          </T>
          {state.serverChoices.map((s) => (
            <Check
              key={s.origin}
              checked={s.checked}
              title={s.name}
              note={threads(s.threads)}
              count={s.needsYou}
              onPress={() => home.toggleServer(s.origin)}
            />
          ))}
        </>
      )}
      {state.sessionChoices.length > 0 && (
        <>
          <T accessibilityRole="header" style={styles.heading}>
            Sessions
          </T>
          {state.sessionChoices.map((s) => (
            <Check
              key={s.key}
              checked={s.checked}
              disabled={!!s.included}
              title={s.title}
              note={(s.included
                ? [`Included with ${s.included}`, threads(s.threadCount)]
                : [s.server, lastSegment(s.directory), threads(s.threadCount)]
              )
                .filter(Boolean)
                .join(" · ")}
              count={s.needsYouCount}
              onPress={() => home.toggleSession(s.key)}
            />
          ))}
        </>
      )}
      {state.filtered && state.count === 0 && (
        <T style={styles.meta}>No threads match this filter.</T>
      )}
      <Button label={`Show ${threads(state.count)}`} onPress={() => router.back()} />
      {state.filtered && <Button quiet label="Show everything" onPress={home.showAll} />}
    </ScrollView>
  )
}

function Check(props: {
  checked: boolean
  disabled?: boolean
  title: string
  note: string
  count: number
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: props.checked, disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.row, props.disabled && styles.included]}
    >
      <Icon
        name={props.checked ? "checkmark.circle.fill" : "circle"}
        tint={props.checked ? color.primary : color.borderStrong}
        size={24}
      />
      <View style={styles.grow}>
        <T numberOfLines={2}>{props.title}</T>
        <T style={styles.meta}>{props.note}</T>
      </View>
      {props.count > 0 && <T style={styles.meta}>{needs(props.count)}</T>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 8 },
  heading: { fontFamily: font.serifMedium, fontSize: pt(20), marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 },
  grow: { flex: 1 },
  included: { opacity: 0.5 },
  meta: { fontSize: pt(13), color: color.mutedForeground },
})
