// The cards of the open tab, or of Snoozed and Archived, with their states around them. Every
// card is scoped to its own server.
import {
  entryKey,
  type ServerEntry,
  sessionNames,
  threadKey,
  withStarting,
} from "@threadwrangler/core"
import { router } from "expo-router"
import { useMemo } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { useEach } from "../ui/hub.tsx"
import { Icon, T } from "../ui/kit.tsx"
import { HubScope, useServers, useServersHome } from "../ui/servers.tsx"
import { color, font } from "../ui/theme.ts"
import { AwayCard } from "./AwayCard.tsx"
import { Card } from "./Card.tsx"
import { RequestCard } from "./Requests.tsx"
import { Swipe } from "./Swipe.tsx"
import { Banners, Empty, Link, Loading } from "./states.tsx"

type Props = {
  // The key of the thread open beside the list.
  open?: string | null
  onOpen: (server: string, id: string) => void
}

export function List({ open, onOpen }: Props) {
  const servers = useServers()
  const state = useServersHome()
  const starts = useEach(useMemo(() => servers.entries.map((e) => e.hub.start), [servers.entries]))
  // What the server has, with what is on its way to it from here.
  const requests = servers.entries.flatMap((e, i) => {
    const start = starts[i]
    if (!start || !e.signedIn || (state.server && state.server !== e.server.origin)) return []
    const sent = state.requests.filter((r) => r.server === e.server.origin)
    return withStarting(sent, start, state.now).map((request) => ({
      server: e.server.origin,
      request,
    }))
  })
  const away = state.awayView
  const entries = away ? state[away] : state.shown
  const fresh = away ? [] : state.fresh
  const from = (server: string) => {
    const found = state.named && state.servers.find((s) => s.origin === server)
    return found ? { name: found.name, offline: found.state === "offline" } : undefined
  }
  const card = (entry: ServerEntry) => ({
    entry,
    selected: open === entryKey(entry),
    onOpen: (id: string) => onOpen(entry.server, id),
    from: from(entry.server),
  })
  const swiped = (entry: ServerEntry) => (
    <HubScope key={entryKey(entry)} server={entry.server}>
      <Swipe entry={entry}>
        {away ? <AwayCard {...card(entry)} /> : <Card {...card(entry)} />}
      </Swipe>
    </HubScope>
  )
  const server = state.servers.find((s) => s.origin === state.server)
  const chosen = [server?.name, sessionNames(state.picked, state.sessions)].filter(Boolean)
  return (
    <View style={styles.list}>
      <Banners />
      {chosen.length > 0 && (
        <View style={styles.filter}>
          <Pressable style={styles.grow} onPress={() => router.push("/filter")}>
            <T numberOfLines={1}>{chosen.join(" · ")}</T>
          </Pressable>
          <Link label="Clear" onPress={servers.home.showAll} />
        </View>
      )}
      {state.loading && <Loading />}
      {fresh.map((entry) => (
        <HubScope key={entryKey(entry)} server={entry.server}>
          <Card {...card(entry)} />
        </HubScope>
      ))}
      {!away &&
        requests.map(({ server, request }) => (
          <HubScope key={threadKey(server, request.id)} server={server}>
            <RequestCard request={request} />
          </HubScope>
        ))}
      {entries.map(swiped)}
      {state.readAt !== null && entries.length === 0 && fresh.length === 0 && (
        <Empty state={state} />
      )}
      {state.finished.length > 0 && (
        <View style={styles.section}>
          <T accessibilityRole="header" style={styles.muted}>
            Finished
          </T>
          {state.finished.map(swiped)}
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
              onPress={() => servers.home.navigate(`#${view}`)}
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
