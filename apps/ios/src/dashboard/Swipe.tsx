// Swipe a card to put it away (or bring it back). Offered only when the hub has Snooze and Archive.
import type { HomeEntry } from "@status-hub/contract"
import type { SFSymbol } from "expo-symbols"
import { type ReactNode, useRef } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable"
import { useHub, useStore } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { chooseSnooze, shelve } from "./actions.ts"

export function Swipe({ entry, children }: { entry: HomeEntry; children: ReactNode }) {
  const hub = useHub()
  const { features } = useStore(hub.home)
  const row = useRef<SwipeableMethods>(null)
  if (!features.shelf) return children
  const w = entry.workstream
  const run = (work: () => void) => () => {
    row.current?.close()
    work()
  }
  const act = (action: "archive" | "end" | "restore") => run(() => void shelve(hub, w.id, action))
  const actions = () => (
    <View style={styles.tray}>
      {w.snoozed ? (
        <Action icon="clock.arrow.circlepath" label="End" onPress={act("end")} dark />
      ) : w.archived ? (
        <Action icon="arrow.uturn.backward" label="Restore" onPress={act("restore")} dark />
      ) : (
        <>
          <Action icon="clock" label="Snooze" onPress={run(() => chooseSnooze(hub, w.id))} />
          <Action icon="archivebox" label="Archive" onPress={act("archive")} dark />
        </>
      )}
    </View>
  )
  const names = w.snoozed ? ["End snooze"] : w.archived ? ["Restore"] : ["Snooze", "Archive"]
  return (
    <View
      accessibilityActions={names.map((name) => ({ name }))}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === "Snooze") chooseSnooze(hub, w.id)
        else if (actionName === "Archive") act("archive")()
        else if (actionName === "Restore") act("restore")()
        else act("end")()
      }}
    >
      <ReanimatedSwipeable ref={row} renderRightActions={actions} overshootRight={false}>
        {children}
      </ReanimatedSwipeable>
    </View>
  )
}

function Action(props: { icon: SFSymbol; label: string; dark?: boolean; onPress: () => void }) {
  const ink = props.dark ? color.onPrimary : color.foreground
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={[styles.action, props.dark && styles.dark]}
    >
      <Icon name={props.icon} tint={ink} />
      <T style={[styles.label, { color: ink }]}>{props.label}</T>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  tray: { flexDirection: "row", gap: 8, paddingLeft: 8 },
  action: {
    width: 76,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#ececee",
  },
  dark: { backgroundColor: color.primary },
  label: { fontSize: 13, fontFamily: font.medium },
})
