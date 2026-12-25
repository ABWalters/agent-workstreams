// The To picker: search, the recent sessions, then every session by project (the core arranges
// them). With several servers the recent ones are of all of them and the rest go by server.
import type { KnownSession } from "@threadwrangler/contract"
import { agoText, arrange, selectable } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { T } from "./kit.tsx"
import { ServerBadge } from "./ServerBadge.tsx"
import { color, font } from "./theme.ts"

type Server = { origin: string; sessions: KnownSession[] }

type Props = {
  servers: Server[]
  // Servers nothing can be started on from the app, by address.
  without: string[]
  onPick: (server: string, session: KnownSession) => void
}

type Item = { server: string; session: KnownSession; where: string }

// A group is one server's sessions, or goes by a name.
type Group = { key: string; name?: string; server?: string; items: Item[] }

function groupsOf(servers: Server[], query: string): Group[] {
  const [only] = servers
  if (servers.length === 1 && only) {
    const view = arrange(only.sessions, query)
    const items = (sessions: KnownSession[]) =>
      sessions.map((session) => ({ server: only.origin, session, where: "" }))
    return [
      { key: "recent", name: "Recent", items: items(view.recent) },
      ...view.groups.map((g) => ({
        key: `in ${g.name}`,
        name: g.name || "No folder",
        items: items(g.sessions),
      })),
    ]
  }
  const each = servers.map((s) => {
    const view = arrange(s.sessions, query)
    const item = (session: KnownSession, where: string) => ({ server: s.origin, session, where })
    return {
      recent: view.recent.map((x) => item(x, "")),
      group: {
        key: s.origin,
        server: s.origin,
        items: view.groups.flatMap((g) => g.sessions.map((x) => item(x, g.name))),
      },
    }
  })
  const recent = each
    .flatMap((e) => e.recent)
    .sort((a, b) => (b.session.lastSeen ?? "").localeCompare(a.session.lastSeen ?? ""))
    .slice(0, 3)
  return [{ key: "recent", name: "Recent", items: recent }, ...each.map((e) => e.group)]
}

export function SessionList({ servers, without, onPick }: Props) {
  const [query, setQuery] = useState("")
  const groups = groupsOf(servers, query).filter((g) => g.items.length > 0)
  const none = servers.every((s) => s.sessions.length === 0)
  return (
    <View style={styles.list}>
      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="Search sessions or projects"
        accessibilityLabel="Search sessions or projects"
        autoCorrect={false}
      />
      {groups.map((group) => (
        <View key={group.key}>
          {group.server ? (
            <View style={styles.server}>
              <ServerBadge server={group.server} size="row" full />
            </View>
          ) : (
            <T style={styles.group}>{group.name}</T>
          )}
          {group.items.map(({ server, session: s, where }) => (
            <Pressable
              key={`${server} ${s.id}`}
              accessibilityRole="button"
              disabled={!selectable(s)}
              onPress={() => onPick(server, s)}
              style={[styles.row, !selectable(s) && styles.gone]}
            >
              <T numberOfLines={1}>{s.title}</T>
              <View style={styles.from}>
                {servers.length > 1 && group.key === "recent" && (
                  <ServerBadge server={server} size="meta" full />
                )}
                <T style={styles.meta}>
                  {[where, s.status === "gone" ? "ended" : agoText(s.lastSeen, Date.now())]
                    .filter(Boolean)
                    .join(" · ")}
                </T>
              </View>
            </Pressable>
          ))}
        </View>
      ))}
      {groups.length === 0 && (
        <T style={styles.meta}>
          {none
            ? "The server has not met a session yet. Ask an agent to open a thread first."
            : "No session matches."}
        </T>
      )}
      {without.map((origin) => (
        <View key={origin}>
          <View style={styles.server}>
            <ServerBadge server={origin} size="row" full />
          </View>
          <T style={styles.meta}>You cannot start threads here from the app yet.</T>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  search: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: color.muted,
    fontSize: 16,
  },
  group: { fontFamily: font.bold, fontSize: 13, color: color.mutedForeground, marginTop: 6 },
  row: { minHeight: 48, justifyContent: "center" },
  gone: { opacity: 0.4 },
  server: { flexDirection: "row", minHeight: 36, alignItems: "center", marginTop: 6 },
  from: { flexDirection: "row", alignItems: "center", gap: 8 },
  meta: { fontSize: 13, color: color.mutedForeground },
})
