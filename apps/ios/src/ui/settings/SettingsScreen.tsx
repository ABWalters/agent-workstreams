// Settings, one page. Its sub-screens open in the same column, so beside the list on a wide screen
// they stay where a thread would be.
import { pauseTimes, type Headline as Words } from "@threadwrangler/core"
import Constants from "expo-constants"
import { useEffect, useState } from "react"
import { Platform, ScrollView, StyleSheet, View } from "react-native"
import { useHub, useStore } from "../hub.tsx"
import { IconButton, T } from "../kit.tsx"
import { color, font } from "../theme.ts"
import { choose } from "./choose.ts"
import { DeviceSection } from "./DeviceSection.tsx"
import { Headline } from "./Headline.tsx"
import { KeyScreen } from "./KeyScreen.tsx"
import { Languages } from "./Languages.tsx"
import { PauseUntil } from "./PauseUntil.tsx"
import { Row, styles as rows, Section, SwitchRow } from "./pieces.tsx"
import { QuietSection } from "./QuietSection.tsx"
import { SharedSections } from "./SharedSections.tsx"
import { useDevice } from "./useDevice.ts"
import { WindowEditor } from "./WindowEditor.tsx"

type Screen = "main" | "key" | "languages" | "pause" | { window: number }

const TITLES = { main: "Settings", key: "OpenAI key", languages: "Languages", pause: "Pause" }

// How often the headline is worked out again while the screen is open.
const TICK_MS = 15_000

export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const hub = useHub()
  const state = useStore(hub.settings)
  const home = useStore(hub.home)
  const native = useStore(hub.nativePage)
  const { device, set, askMic } = useDevice(hub.origin, (text) => hub.notices.notify({ text }))
  const [screen, setScreen] = useState<Screen>("main")
  const [now, setNow] = useState(() => Date.now())
  const name = Platform.OS === "ios" && Platform.isPad ? "iPad" : "iPhone"
  const { data, status } = state
  const off = status === "offline"
  const save = hub.settings.save

  useEffect(() => (hub.hosted ? undefined : hub.settings.connect()), [hub])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  // What the hub said last may have ended a quiet time since.
  // biome-ignore lint/correctness/useExhaustiveDependencies: new data means a new now
  useEffect(() => setNow(Date.now()), [data])

  const pause = (at: Date) => void save({ pauseUntil: at.toISOString() })
  const choosePause = () =>
    choose("Pause on all devices", [
      ...pauseTimes(new Date()).map((t): [string, () => void] => [t.label, () => pause(t.at)]),
      ["Pick a time…", () => setScreen("pause")],
    ])
  const act = (action: Words["actions"][number]["id"]) => {
    if (action === "pause" || action === "change") choosePause()
    else if (action === "resume") void save({ pauseUntil: null })
    else void save({ skip: action === "skip" })
  }

  const window = typeof screen === "object" ? data?.settings.windows[screen.window] : undefined
  const title = typeof screen === "object" ? "Quiet hours" : TITLES[screen]
  const back = () => (screen === "main" ? onClose() : setScreen("main"))

  const where = (
    <Section title="Hub">
      <Row
        label={hub.origin.replace(/^https:\/\//, "")}
        note={off || home.offline ? "Not connected" : "Connected"}
      />
      <Row label="Change hub" onPress={() => void hub.change()} />
      {hub.hosted && <Row label="Sign out" onPress={() => void hub.signOut()} />}
    </Section>
  )

  const main = () => (
    <>
      {!hub.hosted && shared()}
      {where}
      <T style={styles.version}>Threadwrangler {Constants.expoConfig?.version}</T>
    </>
  )

  // What only a local hub has.
  const shared = () => (
    <>
      <Headline
        state={state}
        device={device}
        name={name}
        now={now}
        retry={() => void hub.settings.load()}
        turnOn={() => void set(true)}
        act={act}
      />
      {status === "old" && (
        <T style={rows.meta}>
          Your hub is too old for quiet times and pauses. Update the hub to use them.
        </T>
      )}
      {data && status !== "old" && (
        <>
          <QuietSection
            settings={data.settings}
            now={now}
            name={name}
            off={off}
            save={save}
            edit={(index) => setScreen({ window: index })}
          />
          <Section title="Notify me when" off={off}>
            <SwitchRow
              label="An agent needs you"
              note="It asks or is blocked. At most one notification every 30 minutes, none while you use the app."
              on={data.settings.notify.needs}
              onChange={(needs) => void save({ notify: { needs } })}
            />
            <SwitchRow
              label="A thread finishes"
              on={data.settings.notify.finished}
              onChange={(finished) => void save({ notify: { finished } })}
            />
          </Section>
        </>
      )}
      {device && (
        <DeviceSection
          device={device}
          name={name}
          origin={hub.origin}
          offline={off}
          canTest={status === "ok"}
          set={(on) => void set(on).then(hub.settings.load)}
          settings={hub.settings}
        />
      )}
      {data && device && status !== "old" && (
        <SharedSections
          data={data}
          device={device}
          name={name}
          off={off}
          save={save}
          openKey={() => setScreen("key")}
          openLanguages={() => setScreen("languages")}
          askMic={() => void askMic()}
        />
      )}
      <Section title="Pages">
        <SwitchRow
          label="Native page"
          note="Draws a thread without a web view. Turn off to use the web page instead."
          on={native}
          onChange={hub.setNativePage}
        />
      </Section>
    </>
  )

  const content = () => {
    if (screen === "main" || !data) return main()
    if (screen === "key") return <KeyScreen voice={data.voiceKey} settings={hub.settings} />
    if (screen === "languages") {
      return (
        <Languages
          picked={data.settings.languages}
          change={(languages) => void save({ languages })}
        />
      )
    }
    if (screen === "pause") {
      return (
        <PauseUntil
          pick={(at) => {
            pause(at)
            setScreen("main")
          }}
        />
      )
    }
    if (!window) return main()
    const windows = data.settings.windows
    return (
      <WindowEditor
        key={screen.window}
        window={window}
        change={(next) =>
          void save({ windows: windows.map((w, i) => (i === screen.window ? next : w)) })
        }
        remove={() => {
          void save({ windows: windows.filter((_, i) => i !== screen.window) })
          setScreen("main")
        }}
      />
    )
  }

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
        {content()}
      </ScrollView>
    </View>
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
