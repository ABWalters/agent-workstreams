// Holds the open hub (choosing it and signing in first), loads the fonts and follows tapped pushes.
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
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardProvider } from "react-native-keyboard-controller"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"
import type { SavedHub } from "../logic/hubs.ts"
import { pushPath } from "../logic/links.ts"
import { sessionFor } from "../native/auth.ts"
import { unregister } from "../native/push.ts"
import { loadHub, saveHub } from "../native/storage.ts"
import { HubProvider, useHub, useStore } from "../ui/hub.tsx"
import { Problem } from "../ui/Problem.tsx"
import { Entrance } from "../ui/signin/Entrance.tsx"
import { Hubs } from "../ui/signin/Hubs.tsx"
import { styles } from "../ui/styles.ts"

const SHEET = { presentation: "formSheet", sheetGrabberVisible: true } as const

export default function Layout() {
  const [hub, setHub] = useState<SavedHub | null | undefined>(undefined)
  // Whether a hosted hub has tokens here; unknown until the keychain has said.
  const [known, setKnown] = useState<{ origin: string; signedIn: boolean }>()
  const session = hub?.hosted ? sessionFor(hub.origin) : null
  const signedIn = known && known.origin === session?.origin ? known.signedIn : undefined
  // The sign-in ended under the user's hands, as opposed to their signing out.
  const [ended, setEnded] = useState(false)
  const leaving = useRef(false)
  // A hub just named by its address opens its sign-in pages by itself.
  const [auto, setAuto] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [adding, setAdding] = useState(false)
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
    if (!session) return
    const say = (signedIn: boolean) => setKnown({ origin: session.origin, signedIn })
    session.signedIn().then(say, () => say(false))
    return session.onEnded(() => {
      setEnded(!leaving.current)
      setAuto(false)
      say(false)
    })
  }, [session])

  const change = useCallback(async () => setSwitching(true), [])

  const signOut = useCallback(async () => {
    leaving.current = true
    setAuto(false)
    await session?.signOut()
    leaving.current = false
  }, [session])

  const open = async (next: SavedHub, signIn = false) => {
    if (hub && !hub.hosted && hub.origin !== next.origin) await unregister(hub.origin)
    await saveHub(next)
    setSwitching(false)
    setAdding(false)
    setEnded(false)
    setAuto(signIn)
    setHub(next)
  }

  const signedInTo = async (next: SavedHub) => {
    await open(next)
    setKnown({ origin: next.origin, signedIn: true })
  }

  if (hub === undefined || (!fonts && !fontError)) return null
  if (session && signedIn === undefined && !adding) return null
  return (
    <GestureHandlerRootView style={styles.screen}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          {hub && !adding && (!session || signedIn) ? (
            <HubProvider
              key={hub.origin}
              origin={hub.origin}
              session={session}
              change={change}
              signOut={signOut}
            >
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
            <Entrance
              key={adding ? "adding" : (hub?.origin ?? "none")}
              hub={adding ? null : hub}
              ended={ended}
              auto={auto}
              onBack={adding ? () => setAdding(false) : undefined}
              onOpen={(next, signIn) => void open(next, signIn)}
              onSignedIn={(next) => void signedInTo(next)}
              onOther={() => setSwitching(true)}
            />
          )}
          {switching && (
            <Hubs
              current={hub?.origin}
              onPick={(next) => void open(next, next.hosted)}
              onAdd={() => {
                setSwitching(false)
                setAdding(true)
              }}
              onClose={() => setSwitching(false)}
            />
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
        title="Update your server"
        message="This app needs a newer server. Update the server, then try again."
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
