// A snoozed or archived workstream: when it is back, or who put it away.
import type { HomeEntry } from "@status-hub/contract"
import { archivedLine, rowModel, sayTime } from "@status-hub/core"
import { Pressable, StyleSheet, View } from "react-native"
import { Pill, T } from "../ui/kit.tsx"
import { Orb } from "../ui/Orb.tsx"
import { color, font } from "../ui/theme.ts"

type Props = { entry: HomeEntry; selected?: boolean; onOpen: (id: string) => void }

export function AwayCard({ entry, selected, onOpen }: Props) {
  const w = entry.workstream
  const needs = w.snoozed ? rowModel(entry).needs : null
  const line = w.snoozed
    ? `Back ${sayTime(new Date(w.snoozed.until))}`
    : w.archived
      ? archivedLine(w.archived)
      : ""
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(w.id)}
      style={[styles.card, selected && styles.selected]}
    >
      <Orb id={w.id} />
      <View style={styles.body}>
        <T style={styles.title} numberOfLines={1}>
          {w.title}
        </T>
        <T style={styles.line} numberOfLines={2}>
          {line}
        </T>
        {!!needs && (
          <View style={styles.chips}>
            <Pill text={needs} />
          </View>
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.background,
  },
  selected: { borderColor: color.primary, borderWidth: 1.5 },
  body: { flex: 1, gap: 3 },
  title: { fontFamily: font.bold, fontSize: 16 },
  line: { color: color.mutedForeground },
  chips: { flexDirection: "row", marginTop: 6 },
})
