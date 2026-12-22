// Holds the hub address (asking for it first), loads the fonts and follows tapped pushes.
import { HankenGrotesk_400Regular } from "@expo-google-fonts/hanken-grotesk/400Regular"
import { HankenGrotesk_500Medium } from "@expo-google-fonts/hanken-grotesk/500Medium"
import { HankenGrotesk_600SemiBold } from "@expo-google-fonts/hanken-grotesk/600SemiBold"
import { Newsreader_500Medium } from "@expo-google-fonts/newsreader/500Medium"
import { Newsreader_600SemiBold } from "@expo-google-fonts/newsreader/600SemiBold"
import { useFonts } from "expo-font"
import * as Notifications from "expo-notifications"
import { router, Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { useCallback, useEffect, useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardProvider } from "react-native-keyboard-controller"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import { pushPath } from "../logic/links.ts"
import { unregister } from "../native/push.ts"
import { forgetHub, loadHub, saveHub } from "../native/storage.ts"
import { HubProvider } from "../ui/hub.tsx"
import { Setup } from "../ui/Setup.tsx"
import { styles } from "../ui/styles.ts"

const SHEET = { presentation: "formSheet", sheetGrabberVisible: true } as const

export default function Layout() {
  const [hub, setHub] = useState<string | null | undefined>(undefined)
  const [fonts, fontError] = useFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
  })

  useEffect(() => {
    loadHub().then(setHub, () => setHub(null))
  }, [])

  const change = useCallback(async () => {
    if (hub) await unregister(hub)
    await forgetHub()
    setHub(null)
  }, [hub])

  const connect = async (origin: string) => {
    await saveHub(origin)
    setHub(origin)
  }

  if (hub === undefined || (!fonts && !fontError)) return null
  return (
    <GestureHandlerRootView style={styles.screen}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          {hub ? (
            <HubProvider origin={hub} change={change}>
              <Pushes />
              <Stack screenOptions={{ headerShadowVisible: false, headerBackTitle: "Back" }}>
                <Stack.Screen name="index" options={{ title: "" }} />
                <Stack.Screen name="start" options={{ ...SHEET, title: "Start a workstream" }} />
                <Stack.Screen name="filter" options={{ ...SHEET, title: "Show sessions" }} />
                <Stack.Screen name="activity" options={{ ...SHEET, title: "Activity" }} />
                <Stack.Screen name="snooze" options={{ ...SHEET, title: "Snooze until" }} />
                <Stack.Screen name="web" options={{ title: "Web version" }} />
              </Stack>
            </HubProvider>
          ) : (
            <SafeAreaView style={styles.screen}>
              <Setup onDone={connect} />
            </SafeAreaView>
          )}
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  )
}

// Also covers the tap that launched the app.
function Pushes() {
  const tapped = Notifications.useLastNotificationResponse()
  useEffect(() => {
    const path = pushPath(tapped?.notification.request.content.data)
    if (!path) return
    router.push({ pathname: "/p/[ref]", params: { ref: path.slice(3) } })
    Notifications.clearLastNotificationResponse()
  }, [tapped])
  return null
}
