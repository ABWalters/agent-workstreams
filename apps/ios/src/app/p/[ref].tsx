// A tapped push: its server turns the reference into a thread. A push from a server that does not
// name itself is asked of each.
import { findPushed } from "@threadwrangler/core"
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect } from "react"
import { ActivityIndicator, View } from "react-native"
import { pushed } from "../../logic/links.ts"
import { follow } from "../../native/follow.ts"
import { useServers } from "../../ui/servers.tsx"
import { styles } from "../../ui/styles.ts"

export default function Pushed() {
  const params = useLocalSearchParams<{ ref: string; server?: string }>()
  const { entries } = useServers()
  const push = pushed(params)
  const ref = push && push !== "home" ? push.ref : null
  useEffect(() => {
    let live = true
    const local = entries.filter((e) => !e.server.hosted).map((e) => e.server)
    const opened = ref ? findPushed(local, { ref, server: params.server }, follow) : null
    void Promise.resolve(opened).then((thread) => {
      if (!live) return
      if (thread) router.replace({ pathname: "/thread/[id]", params: thread })
      else router.dismissTo("/")
    })
    return () => {
      live = false
    }
  }, [ref, params.server, entries])
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "" }} />
      <ActivityIndicator />
    </View>
  )
}
