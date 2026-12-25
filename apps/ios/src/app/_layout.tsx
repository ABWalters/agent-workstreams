// Holds the hub address (asking for it first), loads the fonts and follows tapped pushes.
import { HankenGrotesk_400Regular } from "@expo-google-fonts/hanken-grotesk/400Regular"
import { HankenGrotesk_400Regular_Italic } from "@expo-google-fonts/hanken-grotesk/400Regular_Italic"
import { HankenGrotesk_500Medium } from "@expo-google-fonts/hanken-grotesk/500Medium"
import { HankenGrotesk_600SemiBold } from "@expo-google-fonts/hanken-grotesk/600SemiBold"
import { Newsreader_500Medium } from "@expo-google-fonts/newsreader/500Medium"
import { Newsreader_600SemiBold } from "@expo-google-fonts/newsreader/600SemiBold"
import { useFonts } from "expo-font"
import * as Notifications from "expo-notifications"
import { router, Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { type ReactNode, useCallback, useEffect, useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardProvider } from "react-native-keyboard-controller"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import type { SavedHub } from "../logic/hubs.ts"
import { pushPath } from "../logic/links.ts"
import { sessionFor } from "../native/auth.ts"
import { unregister } from "../native/push.ts"
import { forgetHub, loadHub, saveHub } from "../native/storage.ts"
import { HubProvider, useHub, useStore } from "../ui/hub.tsx"
import { Problem } from "../ui/Problem.tsx"
import { Setup } from "../ui/Setup.tsx"
import { SignIn } from "../ui/SignIn.tsx"
import { styles } from "../ui/styles.ts"

const SHEET = { presentation: "formSheet", sheetGrabberVisible: true } as const

export default function Layout() {
  const [hub, setHub] = useState<SavedHub | null | undefined>(undefined)
  // Whether a hosted hub has tokens here; undefined until the keychain has said.
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined)
  const session = hub?.hosted ? sessionFor(hub.origin) : null
  const [fonts, fontError] = useFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_400Regular_Italic,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    Newsreader_500Medium,
    Newsreader_600SemiBold,
  })

  useEffect(() => {
    loadHub().then(setHub, () => setHub(null))
  }, [])

  useEffect(() => {
    setSignedIn(undefined)
    if (!session) return
    session.signedIn().then(setSignedIn, () => setSignedIn(false))
    return session.onEnded(() => setSignedIn(false))
  }, [session])

  const change = useCallback(async () => {
    if (hub && !hub.hosted) await unregister(hub.origin)
    await forgetHub()
    setHub(null)
  }, [hub])

  const signOut = useCallback(async () => {
    await session?.signOut()
  }, [session])

  const connect = async (next: SavedHub) => {
    await saveHub(next)
    setHub(next)
  }

  if (hub === undefined || (!fonts && !fontError)) return null
  if (session && signedIn === undefined) return null
  return (
    <GestureHandlerRootView style={styles.screen}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          {hub && (!session || signedIn) ? (
            <HubProvider origin={hub.origin} session={session} change={change} signOut={signOut}>
              <Gate>
                <Pushes />
                <Stack screenOptions={{ headerShadowVisible: false, headerBackTitle: "Back" }}>
                  <Stack.Screen name="index" options={{ title: "" }} />
                  <Stack.Screen name="settings" options={{ headerShown: false }} />
                  <Stack.Screen name="start" options={{ ...SHEET, title: "Start a thread" }} />
                  <Stack.Screen name="filter" options={{ ...SHEET, title: "Show sessions" }} />
                  <Stack.Screen name="activity" options={{ ...SHEET, title: "Activity" }} />
                  <Stack.Screen name="snooze" options={{ ...SHEET, title: "Snooze until" }} />
                </Stack>
              </Gate>
            </HubProvider>
          ) : (
            <SafeAreaView style={styles.screen}>
              {hub ? (
                <SignIn origin={hub.origin} onDone={() => setSignedIn(true)} onChange={change} />
              ) : (
                <Setup onDone={connect} />
              )}
            </SafeAreaView>
          )}
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  )
}

// A hub from before the native screens cannot be used: there is no web version to fall back on.
function Gate({ children }: { children: ReactNode }) {
  const hub = useHub()
  const { outdated } = useStore(hub.home)
  if (!outdated) return children
  return (
    <SafeAreaView style={styles.screen}>
      <Problem
        title="Update your hub"
        message="This app needs a newer hub. Update the hub, then try again."
        onRetry={hub.home.refresh}
        onChange={hub.change}
      />
    </SafeAreaView>
  )
}

// Also covers the tap that launched the app.
function Pushes() {
  const tapped = Notifications.useLastNotificationResponse()
  useEffect(() => {
    const path = pushPath(tapped?.notification.request.content.data)
    if (!path) return
    if (path === "/") router.dismissTo("/")
    else router.push({ pathname: "/p/[ref]", params: { ref: path.slice(3) } })
    Notifications.clearLastNotificationResponse()
  }, [tapped])
  return null
}
