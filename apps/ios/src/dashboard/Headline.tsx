import { type HomeSnapshot, sayTime } from "@threadwrangler/core"
import { StyleSheet } from "react-native"
import { T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"

function words(state: HomeSnapshot): [string, string] {
  if (state.loading) return ["Loading…", ""]
  if (state.offline && !state.readAt) return ["Offline.", ""]
  const view = state.awayView
  if (!view) return [state.brief, `${state.counts.moving} with agent.`]
  const count = state[view].length
  const until = state.snoozed[0]?.thread.snoozed?.until
  const next = view === "snoozed" && until ? `Next back ${sayTime(new Date(until))}.` : ""
  return [`${count || "Nothing"} ${view}.`, view === "archived" ? "Nothing is deleted." : next]
}

export function Headline({ state, small }: { state: HomeSnapshot; small?: boolean }) {
  const [fact, context] = words(state)
  const size = small ? styles.small : styles.large
  return (
    <T accessibilityRole="header" style={[styles.head, size]}>
      {fact} <T style={[styles.context, size]}>{context}</T>
    </T>
  )
}

const styles = StyleSheet.create({
  head: { fontFamily: font.serif, letterSpacing: -0.6 },
  context: { fontFamily: font.serifMedium, color: color.mutedForeground },
  large: { fontSize: pt(36), lineHeight: pt(40) },
  small: { fontSize: pt(23), lineHeight: pt(28) },
})
