// Switching hubs: the official one, those used before, and adding your own.
import { useEffect, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { hubName, hubNote, listed, type SavedHub } from "../../logic/hubs.ts"
import { sessionFor } from "../../native/auth.ts"
import { OFFICIAL } from "../../native/official.ts"
import { knownHubs } from "../../native/storage.ts"
import { Icon, T } from "../kit.tsx"
import { color, font } from "../theme.ts"
import { Action, BottomSheet } from "./kit.tsx"

type Props = {
  current: string | undefined
  onPick: (hub: SavedHub) => void
  onAdd: () => void
  onClose: () => void
}

type Entry = SavedHub & { signedIn: boolean }

export function Hubs({ current, onPick, onAdd, onClose }: Props) {
  const [entries, setEntries] = useState<Entry[]>([])
  useEffect(() => {
    let live = true
    void knownHubs().then(async (known) => {
      const found = await Promise.all(
        listed(known, OFFICIAL).map(async (hub) => ({
          ...hub,
          signedIn:
            hub.hosted &&
            (await sessionFor(hub.origin)
              .signedIn()
              .catch(() => false)),
        })),
      )
      if (live) setEntries(found)
    })
    return () => {
      live = false
    }
  }, [])
  return (
    <BottomSheet title="Your servers" onClose={onClose}>
      <View>
        {entries.map((hub) => (
          <Pressable
            key={hub.origin}
            accessibilityRole="button"
            accessibilityState={{ selected: hub.origin === current }}
            style={styles.row}
            onPress={() => onPick({ origin: hub.origin, hosted: hub.hosted })}
          >
            <View style={styles.grow}>
              <T style={styles.name}>{hubName(hub.origin, OFFICIAL)}</T>
              <T style={styles.note}>{hubNote(hub, OFFICIAL, hub.signedIn)}</T>
            </View>
            {hub.hosted && !hub.signedIn && <T style={styles.note}>Sign in</T>}
            {hub.origin === current && <Icon name="checkmark" size={17} />}
          </Pressable>
        ))}
      </View>
      <Action quiet label="Add your own server" onPress={onAdd} />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 58,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  grow: { flex: 1 },
  name: { fontFamily: font.medium },
  note: { fontSize: 14, color: color.mutedForeground },
})
