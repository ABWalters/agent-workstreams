// The status over the owning session, in the bar above a page. A phone's bar gives it two lines
// and a fixed width; the iPad's own bar has room for one.
import type { PageHead } from "@threadwrangler/core"
import { StyleSheet, View } from "react-native"
import { Dot, Icon, T } from "./kit.tsx"
import { ServerBadge } from "./ServerBadge.tsx"
import type { useServers } from "./servers.tsx"
import { color, font } from "./theme.ts"

// Two lines must still fit the bar's 44 points at large text sizes.
const SCALE = 1.2

function Mark({ tone }: { tone: PageHead["tone"] }) {
  if (tone === "finished") return <Icon name="checkmark" size={11} tint={color.done} />
  if (tone === "snoozed") return <Icon name="moon" size={12} tint={color.mutedForeground} />
  const ink =
    tone === "needs" ? color.agent : tone === "agent" ? color.foreground : color.mutedForeground
  return <Dot tone={ink} />
}

// The server, for the bar, once there is more than one.
export function headingServer(
  { entries, entry }: ReturnType<typeof useServers>,
  origin: string,
): { server?: { origin: string; name: string } } {
  const found = entries.length > 1 ? entry(origin) : undefined
  return found ? { server: { origin, name: found.label.name } } : {}
}

export function PageHeading(props: {
  head: PageHead
  width?: number
  wide?: boolean
  server?: { origin: string; name: string }
}) {
  const { head, wide } = props
  const session = (wide ? [head.owner] : [head.session, head.sessionState])
    .filter(Boolean)
    .join(" · ")
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={[head.since, props.server?.name, head.owner].filter(Boolean).join(", ")}
      style={[styles.box, wide && styles.wide, props.width ? { width: props.width } : null]}
    >
      <View style={styles.line}>
        <Mark tone={head.tone} />
        <T
          numberOfLines={1}
          maxFontSizeMultiplier={SCALE}
          style={[styles.status, head.tone === "needs" && styles.needs]}
        >
          {wide && head.time ? `${head.status} · ${head.time}` : head.status}
        </T>
      </View>
      <View style={[styles.under, wide && styles.grow]}>
        {props.server && (
          <View style={[styles.server, wide ? styles.serverWide : styles.serverNarrow]}>
            <ServerBadge server={props.server.origin} size="bar" />
          </View>
        )}
        <T numberOfLines={1} maxFontSizeMultiplier={SCALE} style={[styles.session, styles.grow]}>
          {session}
        </T>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { height: 44, justifyContent: "center" },
  wide: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 12,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
  status: { fontFamily: font.bold, fontSize: 13, lineHeight: 17, flexShrink: 1 },
  needs: { color: color.agentInk },
  session: { fontSize: 12, lineHeight: 16, color: color.mutedForeground },
  grow: { flex: 1 },
  under: { flexDirection: "row", alignItems: "center", gap: 6 },
  server: { flexDirection: "row", flexShrink: 1 },
  serverNarrow: { maxWidth: "62%" },
  serverWide: { maxWidth: 240 },
})
