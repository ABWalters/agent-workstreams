// One thread on a narrow screen: a native bar over the hub's page. A wide screen shows it
// beside the list instead.

import { isThreadId } from "@threadwrangler/contract"
import { seeBack } from "@threadwrangler/core"
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect, useState } from "react"
import { StyleSheet, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { pageMenu } from "../../dashboard/actions.ts"
import { Snack } from "../../dashboard/Snack.tsx"
import { useLeave } from "../../dashboard/useLeave.ts"
import { useWide } from "../../dashboard/useWide.ts"
import type { Head } from "../../page/NativeThread.tsx"
import { useHub, useStore } from "../../ui/hub.tsx"
import { PageHeading } from "../../ui/PageHeading.tsx"
import { ThreadPage } from "../../ui/ThreadPage.tsx"
import { color } from "../../ui/theme.ts"
import { useQueue } from "../../ui/useQueue.ts"

const home = () => router.dismissTo("/")

// The bar's margins, Back and three buttons. The title gets the rest: on iOS 26 a title left to
// fill the space runs under the right-hand buttons.
const BAR_REST = 248

export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const hub = useHub()
  const state = useStore(hub.home)
  const wide = useWide()
  const [loads, setLoads] = useState(0)
  const [reading, setReading] = useState(false)
  const [head, setHead] = useState<Head | null>(null)
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const valid = isThreadId(id)
  const around = useQueue(id)
  const step = (to: string) => router.replace({ pathname: "/thread/[id]", params: { id: to } })
  const listed = [...state.all, ...state.away].find((e) => e.thread.id === id)?.thread
  const thread = head?.thread ?? listed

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
          headerBackButtonDisplayMode: "minimal",
          headerStyle: { backgroundColor: color.background },
          headerShown: !reading,
          gestureEnabled: !reading,
        }}
      />
      {head && (
        <Stack.Title asChild>
          <PageHeading head={head} width={width - insets.left - insets.right - BAR_REST} />
        </Stack.Title>
      )}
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
            accessibilityLabel="More"
            onPress={() =>
              pageMenu(hub, thread, {
                reload: () => setLoads((n) => n + 1),
                after: home,
                head,
              })
            }
          />
        )}
      </Stack.Toolbar>
      <Snack sends={false} />
      <ThreadPage
        key={loads}
        id={id}
        onReading={setReading}
        onHead={setHead}
        title={thread?.title}
        onHome={home}
        onPage={(next) => router.replace({ pathname: "/thread/[id]", params: { id: next } })}
      />
    </View>
  )
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: color.background } })
