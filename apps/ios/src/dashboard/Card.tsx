// One thread. What it says comes from the core's rowModel; this only draws it.
import type { HomeEntry } from "@threadwrangler/contract"
import { backLine, backUnseen, clock, rowModel, unsentLine } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Icon, Pill, T } from "../ui/kit.tsx"
import { NudgeButton } from "../ui/NudgeButton.tsx"
import { Orb } from "../ui/Orb.tsx"
import { ServerBadge } from "../ui/ServerBadge.tsx"
import { useOrbId } from "../ui/servers.tsx"
import { color, font, shadow } from "../ui/theme.ts"

type Props = {
  entry: HomeEntry
  selected?: boolean
  onOpen: (id: string) => void
  // Which server it is from, while more than one shows.
  from?: { server: string; offline: boolean } | undefined
}

export function Card({ entry, selected, onOpen, from }: Props) {
  const hub = useHub()
  const w = entry.thread
  const card = rowModel(entry)
  const orb = useOrbId(w.id)
  const back = backUnseen(w, hub.ports.storage)
  const unsent = unsentLine(useStore(hub.tray), w.id, Date.now())
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onOpen(w.id)}
      style={[styles.card, selected && styles.selected]}
    >
      <Orb id={orb} />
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
        {(card.blocked || card.isNew || card.updated || card.needs || from) && (
          <View style={styles.chips}>
            {card.blocked && <Pill text={card.display.label} ink={color.destructive} />}
            {card.isNew && <Pill text="New" />}
            {!!card.updated && <Pill text={card.updated} />}
            {!!card.needs && <Pill text={card.needs} />}
            {from && (
              <View style={styles.from}>
                <ServerBadge server={from.server} offline={from.offline} />
              </View>
            )}
          </View>
        )}
        {back && (
          <View style={styles.back}>
            <Icon name={back.from === "archive" ? "archivebox" : "clock"} size={14} />
            <T style={styles.small}>{backLine(back).join(" · ")}</T>
          </View>
        )}
        {entry.stale && w.state !== "finished" && (
          <NudgeButton
            thread={w.id}
            stale={entry.stale}
            nudge={entry.nudge}
            onDone={hub.home.refresh}
          />
        )}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  // Takes what the pills leave, so a long name is cut before the line wraps.
  from: { flex: 1, minWidth: 100, flexDirection: "row", justifyContent: "flex-end" },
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
})
