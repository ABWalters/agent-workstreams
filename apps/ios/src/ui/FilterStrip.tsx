// Says a filter is on, wherever it governs what is shown, and clears it.
import { router } from "expo-router"
import { Pressable, StyleSheet, View } from "react-native"
import { Link } from "../dashboard/states.tsx"
import { Icon, T } from "./kit.tsx"
import { useServers, useServersHome } from "./servers.tsx"
import { color, pt } from "./theme.ts"

// What to add on a thread page when the queue has nowhere to go.
export const alone = (around: { previous: unknown; next: unknown }) =>
  around.previous || around.next ? undefined : "Nothing else to go to in this filter."

// `note` follows the choices, such as that nothing else is in them.
export function FilterStrip({ note, inset }: { note?: string; inset?: boolean }) {
  const { home } = useServers()
  const { label } = useServersHome()
  if (label === null) return null
  return (
    <View style={[styles.strip, inset && styles.inset]}>
      <Icon name="line.3.horizontal.decrease" size={15} tint={color.mutedForeground} />
      <Pressable
        style={styles.grow}
        accessibilityRole="button"
        accessibilityLabel={`Filtered to ${label}. Change the filter`}
        onPress={() => router.push("/filter")}
      >
        <T numberOfLines={1}>{label}</T>
        {!!note && <T style={styles.note}>{note}</T>}
      </Pressable>
      <Link label="Clear" onPress={home.showAll} />
    </View>
  )
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  inset: { paddingHorizontal: 16 },
  grow: { flex: 1 },
  note: { fontSize: pt(13), color: color.mutedForeground },
})
