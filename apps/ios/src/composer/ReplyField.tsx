// The message field alone, so a key press redraws nothing else. Its text is the app's own store;
// code changes it only for Send, Undo, a quote, a restore and dictation.
import type { Reply } from "@threadwrangler/core"
import { useSyncExternalStore } from "react"
import { TextInput } from "react-native"
import { color } from "../ui/theme.ts"
import { styles } from "./bar-styles.ts"

type Props = {
  reply: Reply
  placeholder: string
  onSelection: (selection: { start: number; end: number }) => void
  onFocusChange: (focused: boolean) => void
}

export function ReplyField({ reply, placeholder, onSelection, onFocusChange }: Props) {
  const text = useSyncExternalStore(reply.drafts.subscribe, () => reply.drafts.getSnapshot().reply)
  return (
    <TextInput
      style={styles.field}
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
