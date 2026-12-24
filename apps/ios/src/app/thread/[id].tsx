// One thread on a narrow screen: a native bar over the hub's page. A wide screen shows it
// beside the list instead.

import { isThreadId } from "@threadwrangler/contract"
import { seeBack } from "@threadwrangler/core"
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import { pageMenu } from "../../dashboard/actions.ts"
import { Snack } from "../../dashboard/Snack.tsx"
import { useLeave } from "../../dashboard/useLeave.ts"
import { useWide } from "../../dashboard/useWide.ts"
import { useHub, useStore } from "../../ui/hub.tsx"
import { ThreadPage } from "../../ui/ThreadPage.tsx"
import { color } from "../../ui/theme.ts"
import { useQueue } from "../../ui/useQueue.ts"

const home = () => router.dismissTo("/")

export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const hub = useHub()
  const state = useStore(hub.home)
  const wide = useWide()
  const [loads, setLoads] = useState(0)
  const [reading, setReading] = useState(false)
  const valid = isThreadId(id)
  const around = useQueue(id)
  const step = (to: string) => router.replace({ pathname: "/thread/[id]", params: { id: to } })
  const thread = [...state.all, ...state.away].find((e) => e.thread.id === id)?.thread

  useLeave(!wide && valid ? id : null)

  useEffect(() => {
    if (thread) seeBack(thread, hub.ports.storage)
  }, [thread, hub])
  useEffect(() => {
    if (!wide && valid) return
    if (valid) hub.selection.set(id)
    home()
  }, [wide, valid, id, hub])
  if (wide || !valid) return null

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "",
          headerStyle: { backgroundColor: color.background },
          headerShown: !reading,
          gestureEnabled: !reading,
        }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="chevron.left"
          accessibilityLabel="Previous in queue"
          disabled={!around.previous}
          onPress={() => around.previous && step(around.previous)}
        />
        <Stack.Toolbar.Button
          icon="chevron.right"
          accessibilityLabel="Next in queue"
          disabled={!around.next}
          onPress={() => around.next && step(around.next)}
        />
        {thread && (
          <Stack.Toolbar.Button
            icon="ellipsis"
            accessibilityLabel="Snooze or archive"
            onPress={() =>
              pageMenu(hub, thread, { reload: () => setLoads((n) => n + 1), after: home })
            }
          />
        )}
      </Stack.Toolbar>
      <Snack sends={false} />
      <ThreadPage
        key={loads}
        id={id}
        onReading={setReading}
        title={thread?.title}
        onHome={home}
        onPage={(next) => router.replace({ pathname: "/thread/[id]", params: { id: next } })}
      />
    </View>
  )
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: color.background } })
