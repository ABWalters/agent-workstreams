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
import { Quiet } from "./Quiet.tsx"
import { ServerList } from "./ServerList.tsx"
import { ServerScreen } from "./ServerScreen.tsx"
import { useDevice } from "./useDevice.ts"
import { useSharedQuiet } from "./useSharedQuiet.ts"
import { WindowEditor } from "./WindowEditor.tsx"

// A server's own page, or one of its sub-screens. `home` is where Back goes from a sub-screen
// opened from the main page.
type Sub = "key" | "languages"
// The pause picker and a quiet window belong to every server.
type Screen = "main" | "pause" | { window: number } | { server: string; sub?: Sub }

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
  const shared = useSharedQuiet()
  const { local } = shared
  const { device, set } = useDevice(
    local.map((e) => ({ ...e.server, name: e.label.name })),
    (text) => servers.notices.notify({ text }),
  )
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  // What a server said last may have ended a quiet time since.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new data means a new now
  useEffect(() => setNow(Date.now()), [shared.state?.data])

  const at = typeof screen === "object" && "server" in screen ? screen : undefined
  const open = at && servers.entry(at.server)
  const windows = shared.state?.data?.settings.windows ?? []
  const index = typeof screen === "object" && "window" in screen ? screen.window : undefined
  const window = index === undefined ? undefined : windows[index]
  const title = open
    ? at?.sub
      ? TITLES[at.sub]
      : open.label.name
    : window
      ? "Quiet hours"
      : screen === "pause"
        ? TITLES.pause
        : "Settings"
  const back = () => {
    if (screen === "main") return onClose()
    setScreen(at?.sub ? { server: at.server } : "main")
  }
  const pause = (until: Date) => void shared.save({ pauseUntil: until.toISOString() })
  const choosePause = () =>
    choose("Pause on all devices", [
      ...pauseTimes(new Date()).map((t): [string, () => void] => [t.label, () => pause(t.at)]),
      ["Pick a time…", () => setScreen("pause")],
    ])
  const act = (action: Words["actions"][number]["id"]) => {
    if (action === "pause" || action === "change") choosePause()
    else if (action === "resume") void shared.save({ pauseUntil: null })
    else void shared.save({ skip: action === "skip" })
  }

  const main = (
    <>
      {shared.state && (
        <Headline
          state={shared.state}
          device={device}
          name={DEVICE}
          now={now}
          retry={() => void shared.hub?.settings.load()}
          turnOn={() => void set(true)}
          act={act}
        />
      )}
      <ServerList open={(server) => setScreen({ server })} />
      <Quiet shared={shared} now={now} name={DEVICE} edit={(window) => setScreen({ window })} />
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

  const content = () => {
    if (at && open) {
      return (
        <HubScope key={at.server} server={at.server}>
          <OfServer
            sub={at.sub}
            go={(sub) => setScreen({ server: at.server, sub })}
            removed={() => setScreen("main")}
          />
        </HubScope>
      )
    }
    if (screen === "pause") {
      return (
        <PauseUntil
          pick={(until) => {
            pause(until)
            setScreen("main")
          }}
        />
      )
    }
    if (!window) return main
    return (
      <WindowEditor
        key={index}
        window={window}
        change={(next) =>
          void shared.save({ windows: windows.map((w, i) => (i === index ? next : w)) })
        }
        remove={() => {
          void shared.save({ windows: windows.filter((_, i) => i !== index) })
          setScreen("main")
        }}
      />
    )
  }

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <IconButton icon="chevron.left" label="Back" onPress={back} />
        <T accessibilityRole="header" style={styles.title} numberOfLines={1}>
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
        {content()}
      </ScrollView>
    </View>
  )
}

// One server's page, and its sub-screens. Its settings are read while they show.
function OfServer(props: { sub: Sub | undefined; go: (sub: Sub) => void; removed: () => void }) {
  const hub = useHub()
  useEffect(() => (hub.hosted ? undefined : hub.settings.connect()), [hub])
  const { data } = useStore(hub.settings)
  if (props.sub && data) {
    if (props.sub === "key") return <KeyScreen voice={data.voiceKey} settings={hub.settings} />
    return (
      <Languages
        picked={data.settings.languages}
        change={(languages) => void hub.settings.save({ languages })}
      />
    )
  }
  return (
    <ServerScreen
      name={DEVICE}
      openKey={() => props.go("key")}
      openLanguages={() => props.go("languages")}
      removed={props.removed}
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
