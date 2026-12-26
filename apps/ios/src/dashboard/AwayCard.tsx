// A snoozed or archived thread: when it is back, or who put it away.
import type { HomeEntry } from "@threadwrangler/contract"
import { archivedLine, backWhen, rowModel } from "@threadwrangler/core"
import { Pressable, StyleSheet, View } from "react-native"
import { Pill, T } from "../ui/kit.tsx"
import { Orb } from "../ui/Orb.tsx"
import { useOrbId } from "../ui/servers.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { type From, FromLabel } from "./From.tsx"

type Props = {
  entry: HomeEntry
  selected?: boolean
  onOpen: (id: string) => void
  from?: From | undefined
}

export function AwayCard({ entry, selected, onOpen, from }: Props) {
  const w = entry.thread
  const orb = useOrbId(w.id)
  const needs = w.snoozed ? rowModel(entry).needs : null
  const line = w.snoozed ? backWhen(w.snoozed) : w.archived ? archivedLine(w.archived) : ""
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(w.id)}
      style={[styles.card, selected && styles.selected]}
    >
      <Orb id={orb} />
      <View style={styles.body}>
        <T style={styles.title} numberOfLines={1}>
          {w.title}
        </T>
        <T style={styles.line} numberOfLines={2}>
          {line}
        </T>
        {(!!needs || from) && (
          <View style={styles.chips}>
            {!!needs && <Pill text={needs} />}
            {from && <FromLabel from={from} />}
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
  title: { fontFamily: font.bold, fontSize: pt(16) },
  line: { color: color.mutedForeground },
  chips: { flexDirection: "row", marginTop: 6 },
})
