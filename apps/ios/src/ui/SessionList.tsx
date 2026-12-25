// The To picker: search, the recent sessions, then every session by project (the core arranges them).
import type { KnownSession } from "@threadwrangler/contract"
import { agoText, arrange, selectable } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { T } from "./kit.tsx"
import { color, font } from "./theme.ts"

type Props = { sessions: KnownSession[]; onPick: (session: KnownSession) => void }

export function SessionList({ sessions, onPick }: Props) {
  const [query, setQuery] = useState("")
  const view = arrange(sessions, query)
  const groups = [
    ...(view.recent.length > 0 ? [{ name: "Recent", sessions: view.recent }] : []),
    ...view.groups,
  ]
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
          <T style={styles.group}>{group.name || "No folder"}</T>
          {group.sessions.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              disabled={!selectable(s)}
              onPress={() => onPick(s)}
              style={[styles.row, !selectable(s) && styles.gone]}
            >
              <T numberOfLines={1}>{s.title}</T>
              <T style={styles.meta}>
                {s.status === "gone" ? "ended" : agoText(s.lastSeen, Date.now())}
              </T>
            </Pressable>
          ))}
        </View>
      ))}
      {view.groups.length === 0 && (
        <T style={styles.meta}>
          {sessions.length === 0
            ? "The server has not met a session yet. Ask an agent to open a thread first."
            : "No session matches."}
        </T>
      )}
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
  meta: { fontSize: 13, color: color.mutedForeground },
})
