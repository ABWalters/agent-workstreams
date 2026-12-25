// A tapped push: its server turns the reference into a thread. A push from a server that does not
// name itself is asked of each.
import { router, Stack, useLocalSearchParams } from "expo-router"
import { useEffect } from "react"
import { ActivityIndicator, View } from "react-native"
import { pushed, threadOfUrl } from "../../logic/links.ts"
import { useServers } from "../../ui/servers.tsx"
import { styles } from "../../ui/styles.ts"

async function ask(origin: string, ref: string): Promise<{ server: string; id: string } | null> {
  try {
    const res = await fetch(`${origin}/p/${ref}`, { signal: AbortSignal.timeout(8000) })
    const id = threadOfUrl(res.url)
    return id ? { server: origin, id } : null
  } catch {
    return null
  }
}

export default function Pushed() {
  const params = useLocalSearchParams<{ ref: string; server?: string }>()
  const { entries } = useServers()
  const push = pushed(params)
  const ref = push && push !== "home" ? push.ref : null
  useEffect(() => {
    let live = true
    const local = entries.filter((e) => !e.server.hosted)
    const sender = local.filter((e) => e.server.id === params.server)
    const asked = ref ? (sender.length > 0 ? sender : local) : []
    void Promise.all(asked.map((e) => ask(e.server.origin, ref ?? ""))).then((found) => {
      if (!live) return
      const thread = found.find((f) => f !== null)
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
