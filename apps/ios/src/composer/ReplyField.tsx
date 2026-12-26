// The message field alone, so a key press redraws nothing else. Its text is the app's own store;
// code changes it only for Send, Undo, a quote, a restore and dictation.
import type { Reply } from "@threadwrangler/core"
import { useSyncExternalStore } from "react"
import { StyleSheet, TextInput } from "react-native"
import { color, font, pt } from "../ui/theme.ts"

type Props = {
  reply: Reply
  placeholder: string
  onSelection: (selection: { start: number; end: number }) => void
  onFocusChange: (focused: boolean) => void
  // Sharing its row with the primary action.
  compact: boolean
}

export function ReplyField({ reply, placeholder, onSelection, onFocusChange, compact }: Props) {
  const text = useSyncExternalStore(reply.drafts.subscribe, () => reply.drafts.getSnapshot().reply)
  return (
    <TextInput
      style={[styles.field, compact && styles.compact]}
      value={text}
      onChangeText={reply.type}
      onSelectionChange={(e) => onSelection(e.nativeEvent.selection)}
      onFocus={() => onFocusChange(true)}
      onBlur={() => {
        onFocusChange(false)
        reply.save()
      }}
      placeholder={placeholder}
      placeholderTextColor={color.mutedForeground}
      accessibilityLabel="Reply to the agent"
      multiline
    />
  )
}

const styles = StyleSheet.create({
  field: {
    maxHeight: 130,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 8,
    fontSize: pt(16),
    fontFamily: font.sans,
    color: color.foreground,
  },
  compact: { flex: 1, minWidth: 96, paddingTop: 12, paddingBottom: 12 },
})
