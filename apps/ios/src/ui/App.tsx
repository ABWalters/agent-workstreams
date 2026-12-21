// Holds the hub address and where to go in it: Home, a deep link, or a tapped push.
import * as Linking from "expo-linking"
import * as Notifications from "expo-notifications"
import { StatusBar } from "expo-status-bar"
import { useCallback, useEffect, useState } from "react"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import { pushPath, workstreamFromLink } from "../logic/links.ts"
import { unregister } from "../native/push.ts"
import { forgetHub, loadHub, saveHub } from "../native/storage.ts"
import { HubView } from "./HubView.tsx"
import { Setup } from "./Setup.tsx"
import { styles } from "./styles.ts"

// `n` remounts the web view, so asking for the same page again goes there again.
type Target = { path: string; n: number }

export function App() {
  const [hub, setHub] = useState<string | null | undefined>(undefined)
  const [target, setTarget] = useState<Target>({ path: "/", n: 0 })
  const go = useCallback((path: string) => setTarget((t) => ({ path, n: t.n + 1 })), [])

  useEffect(() => {
    loadHub().then(setHub, () => setHub(null))
  }, [])

  // Listening, so that opening the same link again goes there again.
  useEffect(() => {
    const open = (url: string | null) => {
      const id = url ? workstreamFromLink(url) : null
      if (id) go(`/w/${id}`)
    }
    open(Linking.getLinkingURL())
    const listening = Linking.addEventListener("url", (event) => open(event.url))
    return () => listening.remove()
  }, [go])

  // Also covers the tap that launched the app.
  const tapped = Notifications.useLastNotificationResponse()
  useEffect(() => {
    const path = pushPath(tapped?.notification.request.content.data)
    if (!path) return
    go(path)
    Notifications.clearLastNotificationResponse()
  }, [tapped, go])

  const changeHub = useCallback(async () => {
    if (hub) await unregister(hub)
    await forgetHub()
    go("/")
    setHub(null)
  }, [hub, go])

  const connect = async (origin: string) => {
    await saveHub(origin)
    setHub(origin)
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
        {hub === null && <Setup onDone={connect} />}
        {hub && (
          <HubView
            key={`${hub} ${target.n}`}
            origin={hub}
            uri={`${hub}${target.path}`}
            onChangeHub={changeHub}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  )
}
