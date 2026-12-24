// Offline, loading and empty.
import { clock, type HomeSnapshot } from "@threadwrangler/core"
import { Pressable, StyleSheet, View } from "react-native"
import { useHub } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"

export function Offline({ state }: { state: HomeSnapshot }) {
  const hub = useHub()
  if (!state.offline) return null
  return (
    <View style={styles.offline} accessibilityRole="alert">
      <Icon name="wifi.slash" size={18} />
      <View style={styles.grow}>
        <T style={styles.bold}>Can't reach the hub</T>
        <T style={styles.small}>
          {state.readAt
            ? `Showing what was here at ${clock(new Date(state.readAt).toISOString())}`
            : "Check the network, or the address."}
        </T>
      </View>
      {!state.readAt && <Link label="Address" onPress={() => void hub.change()} />}
      <Link label="Retry" onPress={hub.home.refresh} />
    </View>
  )
}

export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <T style={styles.bold}>{label}</T>
    </Pressable>
  )
}

export function Loading() {
  return (
    <View style={styles.list} accessibilityLabel="Loading">
      {["52%", "40%", "60%", "46%"].map((width) => (
        <View key={width} style={styles.skeleton}>
          <View style={[styles.bar, { width: width as `${number}%` }]} />
          <View style={[styles.bar, { width: "90%" }]} />
        </View>
      ))}
    </View>
  )
}

const EMPTY = {
  needs: "You get a notification when an agent asks something.",
  moving: "Nothing is with an agent.",
  idle: "Nothing is idle.",
  snoozed: "Nothing is snoozed.",
  archived: "Nothing is archived.",
}

export function Empty({ state }: { state: HomeSnapshot }) {
  const hub = useHub()
  const view = state.awayView ?? state.tab
  const moving = state.counts.moving
  return (
    <View style={styles.empty}>
      <T style={styles.muted}>
        {!state.awayView && state.nothingHere ? state.nothingHere : EMPTY[view]}
      </T>
      {view === "needs" && moving > 0 && (
        <Link label={`See ${moving} with agent ›`} onPress={() => hub.home.navigate("#moving")} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  offline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: color.muted,
  },
  grow: { flex: 1 },
  bold: { fontFamily: font.bold },
  small: { fontSize: 13, color: color.mutedForeground },
  muted: { color: color.mutedForeground, lineHeight: 22 },
  link: { minHeight: 44, justifyContent: "center" },
  list: { gap: 10 },
  skeleton: {
    gap: 10,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.border,
  },
  bar: { height: 12, borderRadius: 6, backgroundColor: color.muted },
  empty: { paddingVertical: 24 },
})
