// What is unread, over the foot of the page: how many, the next one, and the list of them.
import { blockName, type Mark, type PageSnapshot } from "@threadwrangler/core"
import { useEffect, useRef, useState } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { Link } from "./Marked.tsx"
import { type } from "./text.ts"

const ALL_READ_MS = 1600
const WORD = { new: "New", updated: "Updated", removed: "Removed" }

type Props = {
  snapshot: PageSnapshot
  open: boolean
  onOpen: (open: boolean) => void
  onNext: () => void
}

export function ChangesPill({ snapshot, open, onOpen, onNext }: Props) {
  const { page } = usePage()
  const { marks, unread } = snapshot.changes
  const count = unread.length
  const before = useRef(count)
  const [done, setDone] = useState(false)
  useEffect(() => {
    const finished = count === 0 && before.current > 0
    before.current = count
    setDone(finished)
    if (!finished) return
    const timer = setTimeout(() => setDone(false), ALL_READ_MS)
    return () => clearTimeout(timer)
  }, [count])
  if (snapshot.view?.thread.state === "finished" || (count === 0 && !done)) return null
  const at = (m: Mark) => {
    const i = snapshot.blocks.findIndex((b) => b.id === (m.kind === "removed" ? m.after : m.id))
    return m.kind === "removed" ? i + 0.5 : i
  }
  const rows = Object.values(marks)
    .filter((m) => !m.read || m.badge !== "gone")
    .sort((a, b) => at(a) - at(b))
  const name = (m: Mark) => {
    const block = snapshot.blocks.find((b) => b.id === m.id) ?? m.before
    return block ? blockName(block) : m.id
  }
  return (
    <View pointerEvents="box-none" style={styles.layer}>
      {open && count > 0 && (
        <>
          <Pressable
            accessibilityLabel="Close the list"
            onPress={() => onOpen(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.list}>
            <View style={styles.listHead}>
              <T accessibilityRole="header" style={type.heading}>
                {count} unread
              </T>
              <Link
                label="Mark all read"
                onPress={() => {
                  page.changes.readAll()
                  onOpen(false)
                }}
              />
            </View>
            <ScrollView>
              {rows.map((m) => (
                <View key={m.id} style={styles.row}>
                  <View style={styles.dot}>
                    {m.read ? <Icon name="checkmark" size={11} /> : <View style={styles.unread} />}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onOpen(false)
                      page.show(m.id)
                    }}
                    style={styles.name}
                  >
                    <T numberOfLines={1} style={[type.small, m.read ? type.muted : type.bold]}>
                      {name(m)}
                    </T>
                  </Pressable>
                  {m.read ? (
                    <Link label="Mark unread" onPress={() => page.changes.markUnread(m.id)} />
                  ) : (
                    <T style={[type.caption, type.muted]}>{WORD[m.kind]}</T>
                  )}
                </View>
              ))}
            </ScrollView>
          </View>
        </>
      )}
      <View style={styles.pill}>
        {count === 0 ? (
          <View accessibilityLiveRegion="polite" style={styles.button}>
            <Icon name="checkmark" size={12} />
            <T style={type.small}>All read</T>
          </View>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`${count} unread changes. Show the list`}
              onPress={() => onOpen(!open)}
              style={styles.button}
            >
              <T style={type.small}>
                {count} {count === 1 ? "change" : "changes"}
              </T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onNext} style={styles.button}>
              <T style={[type.small, type.bold]}>Next</T>
              <Icon name="chevron.down" size={11} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "flex-end",
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    marginBottom: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.background,
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
  },
  list: {
    alignSelf: "stretch",
    maxHeight: "70%",
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.background,
  },
  listHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 8,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 8 },
  dot: { width: 14, alignItems: "center" },
  unread: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.agent },
  name: { flex: 1, minHeight: 44, justifyContent: "center" },
})
