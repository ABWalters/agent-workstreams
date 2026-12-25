// One column: iPhone and a narrow Split View. Native bars over the list.
import { activityRows } from "@threadwrangler/core"
import { router, Stack, useFocusEffect } from "expo-router"
import { useCallback, useEffect } from "react"
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useHub, useStore } from "../ui/hub.tsx"
import { color } from "../ui/theme.ts"
import { BottomBar } from "./BottomBar.tsx"
import { Headline } from "./Headline.tsx"
import { List } from "./List.tsx"
import { homeMenu } from "./menu.ts"
import { Snack } from "./Snack.tsx"

const open = (id: string) => router.push({ pathname: "/thread/[id]", params: { id } })

export function Compact() {
  const hub = useHub()
  const state = useStore(hub.home)
  const insets = useSafeAreaInsets()
  const unread = activityRows(state.all).filter((row) => row.unread).length
  // Coming back from a page: what it changed is read again.
  useFocusEffect(useCallback(() => hub.home.refresh(), [hub]))
  // A page that was beside the list when the window became narrow stays on screen.
  const selected = useStore(hub.selection)
  useEffect(() => {
    if (!selected) return
    hub.selection.set(null)
    open(selected)
  }, [selected, hub])

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: true, headerTransparent: true, title: "" }} />
      <Stack.Toolbar placement="left">
        {state.awayView ? (
          <Stack.Toolbar.Button icon="chevron.left" onPress={() => hub.home.navigate("#needs")} />
        ) : hub.hosted ? null : (
          <Stack.Toolbar.Button
            icon={
              state.picked.length > 0
                ? "line.3.horizontal.decrease.circle.fill"
                : "line.3.horizontal.decrease"
            }
            accessibilityLabel="Filter by session"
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
          onPress={() => homeMenu(hub)}
        />
      </Stack.Toolbar>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 90 }]}
        refreshControl={<RefreshControl refreshing={false} onRefresh={hub.home.refresh} />}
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
