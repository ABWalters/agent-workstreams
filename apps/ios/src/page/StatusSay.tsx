// The thread page's status line, under the title. The words and their age come from the core.
import type { Notification, Stale, Thread } from "@threadwrangler/contract"
import { statusLine } from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import { T } from "../ui/kit.tsx"
import { color, font } from "../ui/theme.ts"
import { type } from "./text.ts"

export function StatusSay(props: {
  thread: Thread
  note: Notification | undefined
  stale: Stale | null
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const status = statusLine(props.thread, props.note, props.stale, now)
  if (!status.text) return null
  return (
    <View style={styles.say}>
      <T style={[styles.words, status.old && type.muted]}>{status.text}</T>
      <T style={[type.small, type.muted]}>{status.said}</T>
    </View>
  )
}

const styles = StyleSheet.create({
  say: { marginTop: 16, paddingTop: 14, gap: 3, borderTopWidth: 1, borderColor: color.border },
  words: { fontFamily: font.medium, fontSize: 17, lineHeight: 24 },
})
