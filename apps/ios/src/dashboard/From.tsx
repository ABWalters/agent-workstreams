// The server's name at the foot of a card, and whether it can be reached.
import { StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, pt } from "../ui/theme.ts"

export type From = { name: string; offline: boolean }

export function FromLabel({ from }: { from: From }) {
  return (
    <View style={styles.from}>
      <Icon name={from.offline ? "wifi.slash" : "server.rack"} size={13} />
      <T style={styles.name} numberOfLines={1}>
        {from.name}
        {from.offline ? ", offline" : ""}
      </T>
    </View>
  )
}

const styles = StyleSheet.create({
  from: { flexDirection: "row", alignItems: "center", gap: 5, marginLeft: "auto", flexShrink: 1 },
  name: { fontSize: pt(13), color: color.mutedForeground, flexShrink: 1 },
})
