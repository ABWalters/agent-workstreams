// The marker of an attached file: a row of its own, joined with its neighbours. Never a preview.
import type { FileEntry } from "@threadwrangler/contract"
import { fileSubline } from "@threadwrangler/core"
import type { SFSymbol } from "expo-symbols"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { type } from "./text.ts"

const KIND_ICON: Record<FileEntry["kind"], SFSymbol> = {
  plan: "checklist",
  decision: "signpost.right",
  finding: "magnifyingglass",
  other: "doc.text",
}

export function FileRows({ files, onOpen }: { files: FileEntry[]; onOpen?: (id: string) => void }) {
  const { openFile } = usePage()
  return (
    <View style={styles.rows}>
      {files.map((file, i) => (
        <Pressable
          key={file.id}
          accessibilityRole="button"
          accessibilityLabel={`${file.title}, ${fileSubline(file)}${file.unread ? `, ${badge(file)}` : ""}`}
          onPress={() => (onOpen ?? openFile)(file.id)}
          style={[styles.row, i > 0 && styles.next]}
        >
          <Icon name={KIND_ICON[file.kind]} size={18} tint={color.mutedForeground} />
          <View style={styles.grow}>
            <T
              numberOfLines={1}
              style={[
                type.strong,
                !!file.unread && type.bold,
                file.state === "deleted" && type.struck,
              ]}
            >
              {file.title}
            </T>
            <T style={[type.small, type.muted]}>{fileSubline(file)}</T>
          </View>
          {file.unread ? (
            <View style={styles.badge}>
              <T style={styles.badgeText}>{badge(file)}</T>
            </View>
          ) : null}
          <Icon name="arrow.up.left.and.arrow.down.right" size={13} tint={color.mutedForeground} />
        </Pressable>
      ))}
    </View>
  )
}

const badge = (file: FileEntry) => (file.unread === "new" ? "New" : "Updated")

const styles = StyleSheet.create({
  rows: {
    marginVertical: 8,
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: 16,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  next: { borderTopWidth: 1, borderTopColor: color.border },
  grow: { flex: 1 },
  badge: { borderRadius: 999, paddingHorizontal: 8, backgroundColor: color.agent },
  badgeText: {
    fontSize: pt(12),
    lineHeight: pt(22),
    fontFamily: font.bold,
    color: color.onPrimary,
  },
})
