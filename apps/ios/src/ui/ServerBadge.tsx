// The one way a server is drawn: its sign, then its name. The name gives way where space runs
// short; the sign and the state never do.
import type { ServerSign } from "@threadwrangler/core"
import { StyleSheet, View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import { Icon, T } from "./kit.tsx"
import { useServers } from "./servers.tsx"
import { color, font } from "./theme.ts"

// card: the foot of a card, where a long name is cut. meta: a line of small print. bar: above a page. row: where a server is a
// row or a heading. say: the start of a sentence, without the sign.
type Size = "card" | "meta" | "bar" | "row" | "say"

type Props = {
  server: string
  size?: Size
  // Where a server is chosen, the official one says its name too.
  full?: boolean
  offline?: boolean
}

const SIGN = { card: 13, meta: 13, bar: 12, row: 20, say: 0 }

// The app's own mark: one server, three spokes.
function Mark({ size, tint }: { size: number; tint: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16">
      <Path
        d="M8 8.6V2.6M8 8.6l5.2 3M8 8.6l-5.2 3"
        stroke={tint}
        strokeWidth={1.3}
        strokeLinecap="round"
      />
      <Circle cx={8} cy={8.6} r={2.6} fill={tint} />
      <Circle cx={8} cy={2.6} r={2} fill={tint} />
      <Circle cx={13.2} cy={11.6} r={2} fill={tint} />
      <Circle cx={2.8} cy={11.6} r={2} fill={tint} />
    </Svg>
  )
}

function Sign({ sign, size, tint }: { sign: ServerSign; size: number; tint: string }) {
  if (sign === "official") return <Mark size={size + 1} tint={tint} />
  return <Icon name={sign === "cloud" ? "cloud" : "desktopcomputer"} size={size} tint={tint} />
}

export function ServerBadge({ server, size = "card", full, offline }: Props) {
  const label = useServers().entry(server)?.label
  if (!label) return null
  const bare = label.bare && !full
  const ink = size === "row" || bare ? color.foreground : color.mutedForeground
  return (
    <View
      accessible
      accessibilityLabel={offline ? `${label.name}, offline` : label.name}
      style={[styles.badge, styles[size]]}
    >
      {size !== "say" && <Sign sign={label.sign} size={SIGN[size]} tint={ink} />}
      {!bare && (
        <View style={[styles.name, size === "card" && styles.cut]}>
          <T numberOfLines={1} style={text[size]}>
            {label.name}
          </T>
        </View>
      )}
      {offline && <T style={[text[size], styles.state]}>offline</T>}
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { flexDirection: "row", alignItems: "center", flexShrink: 1, minWidth: 0 },
  card: { gap: 5 },
  meta: { gap: 5 },
  bar: { gap: 4 },
  row: { gap: 12 },
  say: {},
  name: { flexShrink: 1 },
  cut: { maxWidth: 132 },
  state: { flexShrink: 0, color: color.foreground, fontFamily: font.medium },
})

const text = StyleSheet.create({
  card: { fontSize: 13, lineHeight: 18, color: color.mutedForeground },
  meta: { fontSize: 13, lineHeight: 18, color: color.mutedForeground },
  bar: { fontSize: 12, lineHeight: 16, fontFamily: font.medium },
  row: { fontFamily: font.medium },
  say: { fontFamily: font.bold },
})
