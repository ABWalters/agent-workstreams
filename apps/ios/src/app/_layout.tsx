// Holds the saved servers (asking for the first one), loads the fonts and follows tapped pushes.
import { HankenGrotesk_400Regular } from "@expo-google-fonts/hanken-grotesk/400Regular"
import { HankenGrotesk_400Regular_Italic } from "@expo-google-fonts/hanken-grotesk/400Regular_Italic"
import { HankenGrotesk_500Medium } from "@expo-google-fonts/hanken-grotesk/500Medium"
import { HankenGrotesk_600SemiBold } from "@expo-google-fonts/hanken-grotesk/600SemiBold"
import { Newsreader_500Medium } from "@expo-google-fonts/newsreader/500Medium"
import { Newsreader_600SemiBold } from "@expo-google-fonts/newsreader/600SemiBold"
import type { SavedServer } from "@threadwrangler/core"
import { useFonts } from "expo-font"
import * as Notifications from "expo-notifications"
import { router, Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { useEffect, useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardProvider } from "react-native-keyboard-controller"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { pushed } from "../logic/links.ts"
import { sessionFor } from "../native/auth.ts"
import { loadServers } from "../native/storage.ts"
import { ServersProvider } from "../ui/servers.tsx"
import { AddServer } from "../ui/signin/AddServer.tsx"
import { styles } from "../ui/styles.ts"

const SHEET = { presentation: "formSheet", sheetGrabberVisible: true } as const

type Start = { saved: SavedServer[]; signed: string[] }

async function start(): Promise<Start> {
  const saved = await loadServers()
  const hosted = await Promise.all(
    saved
      .filter((s) => s.hosted)
      .map(async (s) => ((await sessionFor(s.origin).signedIn()) ? s.origin : null)),
  )
  return { saved, signed: hosted.filter((origin) => origin !== null) }
}

export default function Layout() {
  const [from, setFrom] = useState<Start>()
  const [fonts, fontError] = useFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_400Regular_Italic,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
  })

  useEffect(() => {
    start().then(setFrom, () => setFrom({ saved: [], signed: [] }))
  }, [])

  if (!from || (!fonts && !fontError)) return null
  return (
    <GestureHandlerRootView style={styles.screen}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <ServersProvider {...from} empty={<AddServer />}>
            <Pushes />
            <Stack screenOptions={{ headerShadowVisible: false, headerBackTitle: "Back" }}>
              <Stack.Screen name="index" options={{ title: "" }} />
              <Stack.Screen name="settings" options={{ headerShown: false }} />
              <Stack.Screen name="add" options={{ headerShown: false, presentation: "modal" }} />
              <Stack.Screen name="start" options={{ ...SHEET, title: "Start a thread" }} />
              <Stack.Screen name="filter" options={{ ...SHEET, title: "Show" }} />
              <Stack.Screen name="activity" options={{ ...SHEET, title: "Activity" }} />
              <Stack.Screen name="snooze" options={{ ...SHEET, title: "Snooze until" }} />
            </Stack>
          </ServersProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  )
}

// Also covers the tap that launched the app.
function Pushes() {
  const tapped = Notifications.useLastNotificationResponse()
  useEffect(() => {
    const push = pushed(tapped?.notification.request.content.data)
    if (!push) return
    if (push === "home") router.dismissTo("/")
    else router.push({ pathname: "/p/[ref]", params: push })
    Notifications.clearLastNotificationResponse()
  }, [tapped])
  return null
}
