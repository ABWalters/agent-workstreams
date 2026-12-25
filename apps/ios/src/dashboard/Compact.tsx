// One column: iPhone and a narrow Split View. Native bars over the list.
import { activityRows } from "@threadwrangler/core"
import { router, Stack, useFocusEffect } from "expo-router"
import { useCallback, useEffect } from "react"
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useStore } from "../ui/hub.tsx"
import { useServers, useServersHome } from "../ui/servers.tsx"
import { color } from "../ui/theme.ts"
import { BottomBar } from "./BottomBar.tsx"
import { Headline } from "./Headline.tsx"
import { List } from "./List.tsx"
import { homeMenu } from "./menu.ts"
import { Snack } from "./Snack.tsx"

const open = (server: string, id: string) =>
  router.push({ pathname: "/thread/[id]", params: { id, server } })

export function Compact() {
  const servers = useServers()
  const state = useServersHome()
  const insets = useSafeAreaInsets()
  const unread = activityRows(state.all).filter((row) => row.unread).length
  const filters = servers.entries.length > 1 || servers.entries.some((e) => !e.hub.hosted)
  const filtered = state.picked.length > 0 || state.server !== null
  // Coming back from a page: what it changed is read again.
  const { refresh } = servers.home
  // Being on Home also ends the walk through the queue.
  useFocusEffect(
    useCallback(() => {
      refresh()
      servers.queue.end()
    }, [refresh, servers.queue]),
  )
  // A page that was beside the list when the window became narrow stays on screen.
  const selected = useStore(servers.selection)
  useEffect(() => {
    if (!selected) return
    servers.selection.set(null)
    open(selected.server, selected.id)
  }, [selected, servers.selection])

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: true, headerTransparent: true, title: "" }} />
      <Stack.Toolbar placement="left">
        {state.awayView ? (
          <Stack.Toolbar.Button
            icon="chevron.left"
            onPress={() => servers.home.navigate("#needs")}
          />
        ) : !filters ? null : (
          <Stack.Toolbar.Button
            icon={
              filtered ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease"
            }
            accessibilityLabel="Filter"
            onPress={() => router.push("/filter")}
          />
        )}
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          accessibilityLabel="Activity"
          onPress={() => router.push("/activity")}
        >
          <Stack.Toolbar.Icon sf="bell" />
          {unread > 0 && <Stack.Toolbar.Badge>{String(unread)}</Stack.Toolbar.Badge>}
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          icon="ellipsis"
          accessibilityLabel="More"
          onPress={() => homeMenu(servers)}
        />
      </Stack.Toolbar>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 90 }]}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
      >
        <Headline state={state} />
        <List onOpen={open} />
      </ScrollView>
      <View
        pointerEvents="box-none"
        style={[styles.bottom, { bottom: Math.max(insets.bottom - 8, 10) }]}
      >
        <Snack />
        <BottomBar />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  content: { paddingHorizontal: 16, paddingTop: 8, gap: 18 },
  bottom: { position: "absolute", left: 0, right: 0 },
})
