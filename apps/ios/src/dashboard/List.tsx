// The cards of the open tab, or of Snoozed and Archived, with their states around them.
import { sessionNames, withStarting } from "@threadwrangler/core"
import { router } from "expo-router"
import { Pressable, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { AwayCard } from "./AwayCard.tsx"
import { Card } from "./Card.tsx"
import { RequestCard } from "./Requests.tsx"
import { Swipe } from "./Swipe.tsx"
import { Empty, Link, Loading, Offline } from "./states.tsx"

type Props = { open?: string | null; onOpen: (id: string) => void }

export function List({ open, onOpen }: Props) {
  const hub = useHub()
  const state = useStore(hub.home)
  const requests = withStarting(state.requests, useStore(hub.start), state.now)
  const away = state.awayView
  const entries = away ? state[away] : state.shown
  const fresh = away ? [] : state.fresh
  return (
    <View style={styles.list}>
      <Offline state={state} />
      {state.picked.length > 0 && (
        <View style={styles.filter}>
          <Pressable style={styles.grow} onPress={() => router.push("/filter")}>
            <T numberOfLines={1}>{sessionNames(state.picked, state.sessions)}</T>
          </Pressable>
          <Link label="Clear" onPress={() => hub.home.chooseSessions([])} />
        </View>
      )}
      {state.loading && <Loading />}
      {fresh.map((entry) => (
        <Card
          key={entry.thread.id}
          entry={entry}
          selected={open === entry.thread.id}
          onOpen={onOpen}
        />
      ))}
      {!away && requests.map((request) => <RequestCard key={request.id} request={request} />)}
      {entries.map((entry) => (
        <Swipe key={entry.thread.id} entry={entry}>
          {away ? (
            <AwayCard entry={entry} selected={open === entry.thread.id} onOpen={onOpen} />
          ) : (
            <Card entry={entry} selected={open === entry.thread.id} onOpen={onOpen} />
          )}
        </Swipe>
      ))}
      {state.readAt !== null && entries.length === 0 && fresh.length === 0 && (
        <Empty state={state} />
      )}
      {state.finished.length > 0 && (
        <View style={styles.section}>
          <T accessibilityRole="header" style={styles.muted}>
            Finished
          </T>
          {state.finished.map((entry) => (
            <Swipe key={entry.thread.id} entry={entry}>
              <Card entry={entry} selected={open === entry.thread.id} onOpen={onOpen} />
            </Swipe>
          ))}
        </View>
      )}
      {!away && state.tab === "needs" && !!state.elsewhere && (
        <T style={styles.muted}>{state.elsewhere}</T>
      )}
      {!away && (
        <View style={styles.foot}>
          {(["snoozed", "archived"] as const).map((view) => (
            <Pressable
              key={view}
              accessibilityRole="button"
              style={styles.footLink}
              onPress={() => hub.home.navigate(`#${view}`)}
            >
              <Icon
                name={view === "snoozed" ? "clock" : "archivebox"}
                size={15}
                tint={color.mutedForeground}
              />
              <T style={styles.muted}>
                {view === "snoozed" ? "Snoozed" : "Archived"}{" "}
                <T style={styles.count}>{state[view].length}</T>
              </T>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  section: { gap: 10 },
  filter: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1 },
  muted: { color: color.mutedForeground },
  foot: { flexDirection: "row", gap: 22 },
  footLink: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44 },
  count: { fontFamily: font.medium },
})
