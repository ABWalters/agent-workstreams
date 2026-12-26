// One thread on a narrow screen: a native bar over the hub's page. A wide screen shows it
// beside the list instead.

import { isThreadId } from "@threadwrangler/contract"
import { seeBack } from "@threadwrangler/core"
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect, useRef, useState } from "react"
import { ActionSheetIOS, StyleSheet, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { pageMenu } from "../../dashboard/actions.ts"
import { Snack } from "../../dashboard/Snack.tsx"
import { useLeave } from "../../dashboard/useLeave.ts"
import { useWide } from "../../dashboard/useWide.ts"
import type { Head } from "../../page/NativeThread.tsx"
import { alone, FilterStrip } from "../../ui/FilterStrip.tsx"
import { useHub, useStore } from "../../ui/hub.tsx"
import { PageHeading, serverName } from "../../ui/PageHeading.tsx"
import { HubScope, useServers, useServersHome } from "../../ui/servers.tsx"
import { ThreadPage } from "../../ui/ThreadPage.tsx"
import { color } from "../../ui/theme.ts"
import { useQueue } from "../../ui/useQueue.ts"

const home = () => router.dismissTo("/")

// The bar's margins, Back and three buttons. The title gets the rest: on iOS 26 a title left to
// fill the space runs under the right-hand buttons.
const BAR_REST = 248

// Which server a thread is on: the one named, by address or by its own id (a link), else the only
// one that has a thread of this id. Where several do, the user is asked.
function useServerOf(id: string, server?: string, from?: string): string | null {
  const { entries } = useServers()
  const state = useServersHome()
  const named = entries.find((e) => e.server.origin === server || (from && e.server.id === from))
  const usable = entries.filter((e) => e.signedIn)
  const having = usable.filter((e) => {
    const home = e.hub.home.getSnapshot()
    return [...home.all, ...home.away].some((x) => x.thread.id === id)
  })
  const waiting = !named && state.servers.some((s) => s.state === "loading")
  const only = having.length === 1 ? having[0] : usable.length === 1 ? usable[0] : undefined
  const found = named ?? (waiting ? undefined : only)
  const ask = !named && !waiting && !found
  // The sheet opens once; `having` is a new list on every render.
  const asked = useRef(false)
  useEffect(() => {
    if (!ask || asked.current) return
    asked.current = true
    if (having.length === 0) return home()
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: "Which server?",
        options: [...having.map((e) => e.server.name), "Cancel"],
        cancelButtonIndex: having.length,
      },
      (index) => {
        const picked = having[index]?.server.origin
        if (picked) router.setParams({ server: picked })
        else home()
      },
    )
  }, [ask, having])
  return found?.server.origin ?? null
}

export default function Screen() {
  const { id, server, from } = useLocalSearchParams<{
    id: string
    server?: string
    from?: string
  }>()
  const origin = useServerOf(id, server, from)
  if (!origin) return <View style={styles.screen} />
  return (
    <HubScope key={`${origin} ${id}`} server={origin}>
      <Page id={id} />
    </HubScope>
  )
}

function Page({ id }: { id: string }) {
  const hub = useHub()
  const servers = useServers()
  const server = hub.origin
  const state = useStore(hub.home)
  const wide = useWide()
  const [loads, setLoads] = useState(0)
  const [reading, setReading] = useState(false)
  const [head, setHead] = useState<Head | null>(null)
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const valid = isThreadId(id)
  const around = useQueue(server, id)
  const step = (to: { server: string; id: string }) =>
    router.replace({ pathname: "/thread/[id]", params: to })
  const listed = [...state.all, ...state.away].find((e) => e.thread.id === id)?.thread
  const thread = head?.thread ?? listed

  useLeave(server, !wide && valid ? id : null)

  useEffect(() => {
    if (thread) seeBack(thread, hub.ports.storage)
  }, [thread, hub])
  useEffect(() => {
    if (!wide && valid) return
    if (valid) servers.selection.set({ server, id })
    home()
  }, [wide, valid, id, server, servers.selection])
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
          <PageHeading
            head={head}
            width={width - insets.left - insets.right - BAR_REST}
            {...serverName(servers, server)}
          />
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
      {!reading && <FilterStrip inset note={alone(around)} />}
      <ThreadPage
        key={loads}
        id={id}
        onReading={setReading}
        onHead={setHead}
        title={thread?.title}
        onHome={home}
        onPage={(next, on = server) => step({ server: on, id: next })}
      />
    </View>
  )
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: color.background } })
