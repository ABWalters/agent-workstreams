// The To picker: search, the recent sessions, then every session by project (the core arranges
// them). With several servers the recent ones are of all of them and the rest go by server.
import type { KnownSession } from "@threadwrangler/contract"
import { agoText, arrange, selectable } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { T } from "./kit.tsx"
import { color, font, pt } from "./theme.ts"

type Server = { origin: string; name: string; sessions: KnownSession[] }

type Props = {
  servers: Server[]
  // Servers nothing can be started on from the app, by name.
  without: string[]
  onPick: (server: string, session: KnownSession) => void
}

type Item = { server: string; session: KnownSession; where: string }

function groupsOf(servers: Server[], query: string): { name: string; items: Item[] }[] {
  const [only] = servers
  if (servers.length === 1 && only) {
    const view = arrange(only.sessions, query)
    const items = (sessions: KnownSession[]) =>
      sessions.map((session) => ({ server: only.origin, session, where: "" }))
    return [
      { name: "Recent", items: items(view.recent) },
      ...view.groups.map((g) => ({ name: g.name || "No folder", items: items(g.sessions) })),
    ]
  }
  const each = servers.map((s) => {
    const view = arrange(s.sessions, query)
    const item = (session: KnownSession, where: string) => ({ server: s.origin, session, where })
    return {
      recent: view.recent.map((x) => item(x, s.name)),
      group: {
        name: s.name,
        items: view.groups.flatMap((g) => g.sessions.map((x) => item(x, g.name))),
      },
    }
  })
  const recent = each
    .flatMap((e) => e.recent)
    .sort((a, b) => (b.session.lastSeen ?? "").localeCompare(a.session.lastSeen ?? ""))
    .slice(0, 3)
  return [{ name: "Recent", items: recent }, ...each.map((e) => e.group)]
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
        <View key={group.name}>
          <T style={styles.group}>{group.name}</T>
          {group.items.map(({ server, session: s, where }) => (
            <Pressable
              key={`${server} ${s.id}`}
              accessibilityRole="button"
              disabled={!selectable(s)}
              onPress={() => onPick(server, s)}
              style={[styles.row, !selectable(s) && styles.gone]}
            >
              <T numberOfLines={1}>{s.title}</T>
              <T style={styles.meta}>
                {[where, s.status === "gone" ? "ended" : agoText(s.lastSeen, Date.now())]
                  .filter(Boolean)
                  .join(" · ")}
              </T>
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
      {without.map((name) => (
        <View key={name}>
          <T style={styles.group}>{name}</T>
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
    fontSize: pt(16),
  },
  group: { fontFamily: font.bold, fontSize: pt(13), color: color.mutedForeground, marginTop: 6 },
  row: { minHeight: 48, justifyContent: "center" },
  gone: { opacity: 0.4 },
  meta: { fontSize: pt(13), color: color.mutedForeground },
})
