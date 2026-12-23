// The page side of a wide screen with nothing open: the headline, the latest notes, what is back soon.
import { clock, type HomeSnapshot, sayTime } from "@status-hub/core"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { Dot, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { Headline } from "./Headline.tsx"

const TONE = {
  attention: color.agent,
  done: color.done,
  neutral: color.neutral,
  you: color.primary,
}

export function Overview({ state, onOpen }: { state: HomeSnapshot; onOpen: (id: string) => void }) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Headline state={{ ...state, awayView: null }} />
      <T accessibilityRole="header" style={styles.heading}>
        Today
      </T>
      {state.feed.slice(0, 7).map((item) => (
        <Pressable
          key={`${item.id} ${item.at}`}
          accessibilityRole="button"
          onPress={() => item.id && onOpen(item.id)}
          style={styles.row}
        >
          <T style={styles.time}>{clock(item.at)}</T>
          <Dot tone={TONE[item.tone]} />
          <View style={styles.grow}>
            <T>{item.text}</T>
            <T style={styles.meta}>{item.meta}</T>
          </View>
        </Pressable>
      ))}
      {state.snoozed.length > 0 && (
        <T accessibilityRole="header" style={styles.heading}>
          Coming back
        </T>
      )}
      {state.snoozed.map((e) => (
        <Pressable
          key={e.workstream.id}
          accessibilityRole="button"
          onPress={() => onOpen(e.workstream.id)}
          style={styles.row}
        >
          <T style={styles.meta}>
            {e.workstream.snoozed?.until
              ? sayTime(new Date(e.workstream.snoozed.until))
              : "On reply"}
          </T>
          <T style={styles.grow}>{e.workstream.title}</T>
        </Pressable>
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { maxWidth: 620, width: "100%", alignSelf: "center", padding: 32, paddingTop: 80 },
  heading: { fontFamily: font.serifMedium, fontSize: 22, marginTop: 34, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 8 },
  time: { width: 46, fontSize: 13, color: color.mutedForeground },
  meta: { fontSize: 13, color: color.mutedForeground },
  grow: { flex: 1 },
})
