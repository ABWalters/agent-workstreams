// One workstream on a narrow screen: a native bar over the hub's page. A wide screen shows it
// beside the list instead.
import { seeBack } from "@status-hub/core"
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect, useState } from "react"
import { StyleSheet, View } from "react-native"
import { isWorkstreamId } from "../../../../../packages/contract/src/ids.ts"
import { pageMenu } from "../../dashboard/actions.ts"
import { Snack } from "../../dashboard/Snack.tsx"
import { useWide } from "../../dashboard/useWide.ts"
import { useHub, useStore } from "../../ui/hub.tsx"
import { PageView } from "../../ui/PageView.tsx"
import { color } from "../../ui/theme.ts"

const home = () => router.dismissTo("/")

export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const hub = useHub()
  const state = useStore(hub.home)
  const wide = useWide()
  const [loads, setLoads] = useState(0)
  const valid = isWorkstreamId(id)
  const workstream = [...state.all, ...state.away].find((e) => e.workstream.id === id)?.workstream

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
      <Stack.Screen options={{ title: "", headerStyle: { backgroundColor: color.background } }} />
      {workstream && (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon="ellipsis"
            accessibilityLabel="Snooze or archive"
            onPress={() =>
              pageMenu(hub, workstream, { reload: () => setLoads((n) => n + 1), after: home })
            }
          />
        </Stack.Toolbar>
      )}
      <Snack />
      <PageView
        key={loads}
        path={`/w/${id}`}
        nativeMenu={!!workstream && state.features.shelf}
        onHome={home}
        onPage={(next) => router.replace({ pathname: "/w/[id]", params: { id: next } })}
      />
    </View>
  )
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: color.background } })
