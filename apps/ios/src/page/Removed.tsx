// The removed blocks of one place, as one line. One block: its name and "Show". More: "N removed",
// which opens the list; each row opens its old text. They are read, and marked unread, as one.
import { blockName, type Mark } from "@threadwrangler/core"
import { useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { Link } from "./Marked.tsx"
import { OldBlock } from "./Old.tsx"
import { type } from "./text.ts"

export function RemovedLine({ marks }: { marks: Mark[] }) {
  const { page, watch } = usePage()
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  const ref = useRef<ViewInstance>(null)
  const read = marks.every((m) => m.read)
  const ids = marks.map((m) => m.id)
  const joined = ids.join(" ")
  useEffect(() => {
    if (!read && ref.current) return watch(joined.split(" "), ref.current, 1)
  }, [read, joined, watch])
  const single = marks.length === 1
  const name = (m: Mark) => (m.before ? blockName(m.before) : m.id)
  const row = (m: Mark, label: string) => (
    <View key={m.id}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: shown === m.id }}
        accessibilityLabel={`${label} ${name(m)}`}
        onPress={() => setShown(shown === m.id ? null : m.id)}
        style={styles.line}
      >
        {single && read && <Icon name="checkmark" size={11} />}
        {single && <T style={[type.small, type.bold]}>Removed</T>}
        <T numberOfLines={1} style={[type.small, type.muted, styles.name]}>
          {name(m)}
        </T>
        <T style={[type.small, type.bold]}>{shown === m.id ? "Hide" : "Show"}</T>
      </Pressable>
      {shown === m.id && m.before ? <OldBlock block={m.before} headless /> : null}
    </View>
  )
  return (
    <View ref={ref} collapsable={false}>
      {!single && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={styles.line}
        >
          {read && <Icon name="checkmark" size={11} />}
          <T style={[type.small, type.bold]}>{marks.length} removed</T>
          <T numberOfLines={1} style={[type.small, type.muted, styles.name]}>
            {open ? "" : marks.map(name).join(", ")}
          </T>
          <Icon name={open ? "chevron.down" : "chevron.right"} size={11} />
        </Pressable>
      )}
      {(single || open) && marks.map((m) => row(m, "Removed"))}
      {read && (open || shown) && (
        <Link label="Mark unread" onPress={() => page.changes.markUnread(...ids)} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 40,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
  },
  name: { flex: 1 },
})
