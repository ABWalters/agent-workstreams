// One thread. What it says comes from the core's rowModel; this only draws it.
import type { HomeEntry } from "@threadwrangler/contract"
import {
  backLine,
  backUnseen,
  clock,
  nudgeButton,
  rowModel,
  unsentLine,
} from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Icon, Pill, T } from "../ui/kit.tsx"
import { Orb } from "../ui/Orb.tsx"
import { color, font, shadow } from "../ui/theme.ts"

type Props = { entry: HomeEntry; selected?: boolean; onOpen: (id: string) => void }

export function Card({ entry, selected, onOpen }: Props) {
  const hub = useHub()
  const w = entry.thread
  const card = rowModel(entry)
  const back = backUnseen(w, hub.ports.storage)
  const unsent = unsentLine(useStore(hub.tray), w.id, Date.now())
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(w.id)}
      style={[styles.card, selected && styles.selected]}
    >
      <Orb id={w.id} />
      <View style={styles.body}>
        <View style={styles.row}>
          <T style={styles.title} numberOfLines={1}>
            {w.title}
          </T>
          <T style={styles.time}>{clock(card.at)}</T>
        </View>
        {!!unsent && <T style={[styles.line, styles.unsent]}>{unsent}</T>}
        {!unsent && !!card.line && (
          <T style={[styles.line, card.sending && styles.sending]} numberOfLines={2}>
            {card.line}
          </T>
        )}
        {(card.blocked || card.isNew || card.updated || card.needs) && (
          <View style={styles.chips}>
            {card.blocked && <Pill text={card.display.label} ink={color.destructive} />}
            {card.isNew && <Pill text="New" />}
            {!!card.updated && <Pill text={card.updated} />}
            {!!card.needs && <Pill text={card.needs} />}
          </View>
        )}
        {back && (
          <View style={styles.back}>
            <Icon name={back.from === "archive" ? "archivebox" : "clock"} size={14} />
            <T style={styles.small}>{backLine(back).join(" · ")}</T>
          </View>
        )}
        {entry.stale && w.state !== "finished" && <Nudge entry={entry} />}
      </View>
    </Pressable>
  )
}

function Nudge({ entry }: { entry: HomeEntry }) {
  const hub = useHub()
  const [busy, setBusy] = useState(false)
  if (!entry.stale) return null
  const state = nudgeButton(entry.stale, entry.nudge, Date.now(), busy)
  const press = async () => {
    setBusy(true)
    try {
      await hub.nudge(entry.thread.id)
    } catch (error) {
      hub.notices.notify({ text: (error as Error).message })
    }
    setBusy(false)
    hub.home.refresh()
  }
  return (
    <Pressable
      accessibilityRole="button"
      disabled={state.disabled}
      onPress={() => void press()}
      style={styles.nudge}
      hitSlop={6}
    >
      <T style={styles.small}>{state.label}</T>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  unsent: { color: color.destructive },
  card: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.background,
    ...shadow,
  },
  selected: { borderColor: color.primary, borderWidth: 1.5 },
  body: { flex: 1, gap: 3 },
  row: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  title: { flex: 1, fontFamily: font.bold, fontSize: 16 },
  time: { fontSize: 13, color: color.mutedForeground },
  line: { color: color.mutedForeground, lineHeight: 20 },
  sending: { color: color.agentInk },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
  back: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  small: { fontSize: 13 },
  nudge: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
})
