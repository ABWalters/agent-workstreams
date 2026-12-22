// The native "Start a workstream" composer, over the core's controller. With `retry` it only picks
// another session for a request that did not get through.
import { router, useLocalSearchParams } from "expo-router"
import { useEffect, useState } from "react"
import { ScrollView, StyleSheet } from "react-native"
import { useHub, useStore } from "../ui/hub.tsx"
import { SessionList } from "../ui/SessionList.tsx"
import { StartForm } from "../ui/StartForm.tsx"
import { color } from "../ui/theme.ts"

export default function Start() {
  const { retry } = useLocalSearchParams<{ retry?: string }>()
  const hub = useHub()
  const state = useStore(hub.start)
  const { requests } = useStore(hub.home)
  const [picking, setPicking] = useState(false)
  useEffect(() => void hub.start.load(), [hub])
  const request = requests.find((r) => r.id === retry)
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      style={styles.screen}
    >
      {retry || picking ? (
        <SessionList
          sessions={state.sessions}
          onPick={async (s) => {
            if (!retry) {
              hub.start.pick(s.id)
              setPicking(false)
              return
            }
            if (request) await hub.requests.retry(request, s.id)
            hub.home.refresh()
            router.back()
          }}
        />
      ) : (
        <StartForm onPick={() => setPicking(true)} />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 14 },
})
