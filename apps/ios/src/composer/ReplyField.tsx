// The message field alone, so a key press redraws nothing else. Its text is the app's own store;
// code changes it only for Send, Undo, a quote, a restore and dictation.
import type { Reply } from "@status-hub/core"
import { useSyncExternalStore } from "react"
import { StyleSheet, TextInput } from "react-native"
import { color, font } from "../ui/theme.ts"

type Props = {
  reply: Reply
  placeholder: string
  onSelection: (selection: { start: number; end: number }) => void
}

export function ReplyField({ reply, placeholder, onSelection }: Props) {
  const text = useSyncExternalStore(reply.drafts.subscribe, () => reply.drafts.getSnapshot().reply)
  return (
    <TextInput
      style={styles.field}
      value={text}
      onChangeText={reply.type}
      onSelectionChange={(e) => onSelection(e.nativeEvent.selection)}
      onBlur={reply.save}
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
    fontSize: 16,
    fontFamily: font.sans,
    color: color.foreground,
  },
})
