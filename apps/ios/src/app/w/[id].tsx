// One workstream on a narrow screen: a native bar over the hub's page. A wide screen shows it
// beside the list instead.

import { isWorkstreamId } from "@status-hub/contract"
import { seeBack } from "@status-hub/core"
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import { pageMenu } from "../../dashboard/actions.ts"
import { Snack } from "../../dashboard/Snack.tsx"
import { useLeave } from "../../dashboard/useLeave.ts"
import { useWide } from "../../dashboard/useWide.ts"
import { useHub, useStore } from "../../ui/hub.tsx"
import { color } from "../../ui/theme.ts"
import { useQueue } from "../../ui/useQueue.ts"
import { WorkstreamPage } from "../../ui/WorkstreamPage.tsx"

const home = () => router.dismissTo("/")

export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const hub = useHub()
  const state = useStore(hub.home)
  const wide = useWide()
  const [loads, setLoads] = useState(0)
  const [reading, setReading] = useState(false)
  const valid = isWorkstreamId(id)
  const around = useQueue(id)
  const step = (to: string) => router.replace({ pathname: "/w/[id]", params: { id: to } })
  const workstream = [...state.all, ...state.away].find((e) => e.workstream.id === id)?.workstream

  useLeave(!wide && valid ? id : null)

  useEffect(() => {
    if (workstream) seeBack(workstream, hub.ports.storage)
  }, [workstream, hub])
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
        {workstream && (
          <Stack.Toolbar.Button
            icon="ellipsis"
            accessibilityLabel="Snooze or archive"
            onPress={() =>
              pageMenu(hub, workstream, { reload: () => setLoads((n) => n + 1), after: home })
            }
          />
        )}
      </Stack.Toolbar>
      <Snack sends={false} />
      <WorkstreamPage
        key={loads}
        id={id}
        onReading={setReading}
        title={workstream?.title}
        onHome={home}
        onPage={(next) => router.replace({ pathname: "/w/[id]", params: { id: next } })}
      />
    </View>
  )
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: color.background } })
