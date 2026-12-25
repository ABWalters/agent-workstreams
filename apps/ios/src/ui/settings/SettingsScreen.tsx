// Settings, one page. Its sub-screens open in the same column, so beside the list on a wide screen
// they stay where a thread would be.
import { pauseTimes, type Headline as Words } from "@threadwrangler/core"
import Constants from "expo-constants"
import { useEffect, useState } from "react"
import { Platform, ScrollView, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../hub.tsx"
import { IconButton, T } from "../kit.tsx"
import { HubScope, useServers } from "../servers.tsx"
import { color, font } from "../theme.ts"
import { choose } from "./choose.ts"
import { DeviceSection } from "./DeviceSection.tsx"
import { Headline } from "./Headline.tsx"
import { KeyScreen } from "./KeyScreen.tsx"
import { Languages } from "./Languages.tsx"
import { PauseUntil } from "./PauseUntil.tsx"
import { ServerList } from "./ServerList.tsx"
import { ServerScreen } from "./ServerScreen.tsx"
import { type Device, useDevice } from "./useDevice.ts"
import { WindowEditor } from "./WindowEditor.tsx"

// A server's own page, or one of its sub-screens. `home` is where Back goes from a sub-screen
// opened from the main page.
type Sub = "key" | "languages" | "pause" | { window: number }
type Screen = "main" | { server: string; sub?: Sub; home?: boolean }

const TITLES = { key: "OpenAI key", languages: "Languages", pause: "Pause" }

// How often the headline is worked out again while the screen is open.
const TICK_MS = 15_000

const DEVICE = Platform.OS === "ios" && Platform.isPad ? "iPad" : "iPhone"

export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const servers = useServers()
  const { entries } = servers
  const native = useStore(servers.nativePage)
  const [screen, setScreen] = useState<Screen>("main")
  const [now, setNow] = useState(() => Date.now())
  const local = entries.filter((e) => !e.hub.hosted)
  const { device, set } = useDevice(
    local.map((e) => e.server),
    (text) => servers.notices.notify({ text }),
  )
  // The one whose notifications the headline speaks of.
  const first = local[0]?.server.origin
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])

  const open = screen === "main" ? undefined : servers.entry(screen.server)
  const sub = screen === "main" ? undefined : screen.sub
  const title = !open
    ? "Settings"
    : typeof sub === "object"
      ? "Quiet hours"
      : sub
        ? TITLES[sub]
        : open.server.name
  const back = () => {
    if (screen === "main") return onClose()
    setScreen(screen.sub && !screen.home ? { server: screen.server } : "main")
  }

  const main = (
    <>
      {first && (
        <HubScope server={first}>
          <MainHeadline
            now={now}
            device={device}
            turnOn={() => void set(true)}
            pause={() => setScreen({ server: first, sub: "pause", home: true })}
          />
        </HubScope>
      )}
      <ServerList open={(server) => setScreen({ server })} />
      {device && (
        <DeviceSection
          device={device}
          name={DEVICE}
          set={(on) => void set(on)}
          native={native}
          setNative={servers.setNativePage}
        />
      )}
      <T style={styles.version}>Threadwrangler {Constants.expoConfig?.version}</T>
    </>
  )

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <IconButton icon="chevron.left" label="Back" onPress={back} />
        <T accessibilityRole="header" style={styles.title}>
          {title}
        </T>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        key={title}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {screen !== "main" && open ? (
          <HubScope key={screen.server} server={screen.server}>
            <OfServer
              sub={screen.sub}
              now={now}
              go={(sub) => setScreen({ server: screen.server, ...(sub ? { sub } : {}) })}
              done={() => back()}
              removed={() => setScreen("main")}
            />
          </HubScope>
        ) : (
          main
        )}
      </ScrollView>
    </View>
  )
}

// Reads a server's settings while they show, and keeps them current.
function useConnected() {
  const hub = useHub()
  useEffect(() => (hub.hosted ? undefined : hub.settings.connect()), [hub])
  return { hub, state: useStore(hub.settings) }
}

function MainHeadline(props: {
  now: number
  device: Device | null
  turnOn: () => void
  pause: () => void
}) {
  const { hub, state } = useConnected()
  const [now, setNow] = useState(props.now)
  // What the server said last may have ended a quiet time since.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new data means a new now
  useEffect(() => setNow(Date.now()), [state.data, props.now])
  const save = hub.settings.save
  const choosePause = () =>
    choose("Pause on all devices", [
      ...pauseTimes(new Date()).map((t): [string, () => void] => [
        t.label,
        () => void save({ pauseUntil: t.at.toISOString() }),
      ]),
      ["Pick a time…", props.pause],
    ])
  const act = (action: Words["actions"][number]["id"]) => {
    if (action === "pause" || action === "change") choosePause()
    else if (action === "resume") void save({ pauseUntil: null })
    else void save({ skip: action === "skip" })
  }
  return (
    <Headline
      state={state}
      device={props.device}
      name={DEVICE}
      now={now}
      retry={() => void hub.settings.load()}
      turnOn={props.turnOn}
      act={act}
    />
  )
}

function OfServer(props: {
  sub: Sub | undefined
  now: number
  go: (sub?: Sub) => void
  done: () => void
  removed: () => void
}) {
  const { hub, state } = useConnected()
  const { data } = state
  const { sub } = props
  const save = hub.settings.save
  const page = (
    <ServerScreen
      name={DEVICE}
      now={props.now}
      openKey={() => props.go("key")}
      openLanguages={() => props.go("languages")}
      editWindow={(window) => props.go({ window })}
      removed={props.removed}
    />
  )
  if (sub === undefined || !data) return page
  if (sub === "key") return <KeyScreen voice={data.voiceKey} settings={hub.settings} />
  if (sub === "languages") {
    return (
      <Languages
        picked={data.settings.languages}
        change={(languages) => void save({ languages })}
      />
    )
  }
  if (sub === "pause") {
    return (
      <PauseUntil
        pick={(at) => {
          void save({ pauseUntil: at.toISOString() })
          props.done()
        }}
      />
    )
  }
  const windows = data.settings.windows
  const window = windows[sub.window]
  if (!window) return page
  return (
    <WindowEditor
      key={sub.window}
      window={window}
      change={(next) =>
        void save({ windows: windows.map((w, i) => (i === sub.window ? next : w)) })
      }
      remove={() => {
        void save({ windows: windows.filter((_, i) => i !== sub.window) })
        props.done()
      }}
    />
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  bar: { flexDirection: "row", alignItems: "center", padding: 10 },
  title: { flex: 1, textAlign: "center", fontFamily: font.bold, fontSize: 16 },
  spacer: { width: 44 },
  content: { padding: 18, paddingBottom: 48, width: "100%", maxWidth: 620, alignSelf: "center" },
  version: { marginTop: 26, fontSize: 13, color: color.mutedForeground },
})
