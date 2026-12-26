// Asks the agent of a quiet thread for an update, on its Home card and on its page.
import type { NudgeView, Stale } from "@threadwrangler/contract"
import { nudgeButton } from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet } from "react-native"
import { useHub } from "./hub.tsx"
import { T } from "./kit.tsx"
import { color, pt } from "./theme.ts"

export function NudgeButton(props: {
  thread: string
  stale: Stale
  nudge: NudgeView | null
  // Called after the hub answers, so what showed the button reads again.
  onDone: () => void
}) {
  const hub = useHub()
  const [busy, setBusy] = useState(false)
  const state = nudgeButton(props.stale, props.nudge, Date.now(), busy)
  const press = async () => {
    setBusy(true)
    try {
      await hub.nudge(props.thread)
    } catch (error) {
      hub.notices.notify({ text: (error as Error).message })
    }
    setBusy(false)
    props.onDone()
  }
  return (
    <Pressable
      accessibilityRole="button"
      disabled={state.disabled}
      onPress={() => void press()}
      style={styles.nudge}
      hitSlop={8}
    >
      <T style={styles.words}>{state.label}</T>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  words: { fontSize: pt(13) },
  nudge: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
})
