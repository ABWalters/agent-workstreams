// One server's own settings: what it is called, what it may notify about, what it keeps, and
// removing it.
import { addressName, clock, NAME_MAX } from "@threadwrangler/core"
import { useEffect, useState } from "react"
import { Alert, View } from "react-native"
import { lastDay } from "../../logic/sign-in.ts"
import { OFFICIAL } from "../../native/official.ts"
import { pushToken, register } from "../../native/push.ts"
import { useHub, useStore } from "../hub.tsx"
import { T } from "../kit.tsx"
import { useServers, useServersHome } from "../servers.tsx"
import { Action, BottomSheet, styles } from "../signin/kit.tsx"
import { useSignIn } from "../signin/useSignIn.ts"
import { notifying } from "./DeviceSection.tsx"
import { Row, styles as rows, Section, SwitchRow } from "./pieces.tsx"
import { QuietSection } from "./QuietSection.tsx"
import { stateNote } from "./ServerList.tsx"
import { SharedSections } from "./SharedSections.tsx"
import { useDevice } from "./useDevice.ts"

export function ServerScreen(props: {
  name: string
  now: number
  openKey: () => void
  openLanguages: () => void
  editWindow: (index: number) => void
  removed: () => void
}) {
  const { origin, hosted, session, settings, notices } = useHub()
  const servers = useServers()
  const server = servers.entry(origin)?.server
  const state = useServersHome().servers.find((s) => s.origin === origin)
  const { data, status } = useStore(settings)
  const { device, askMic } = useDevice([], (text) => notices.notify({ text }))
  if (!server) return null
  const off = status === "offline"
  const save = settings.save
  const rename = () =>
    Alert.prompt(
      "Name",
      "Shown on its threads and notifications.",
      (text) => {
        const name = text.trim().slice(0, NAME_MAX)
        if (name) servers.rename(origin, name)
      },
      "plain-text",
      server.name,
    )
  const sign = hosted ? "You sign in with your email." : "Your own, no sign-in."
  return (
    <>
      <Section title="Server">
        <Row label="Name" value={server.name} onPress={rename} />
        <Row
          label={addressName(origin, OFFICIAL)}
          note={[origin === OFFICIAL ? "" : sign, state && `${stateNote(state)}.`]
            .filter(Boolean)
            .join(" ")}
        />
      </Section>
      {hosted && session && <SignIn origin={origin} name={props.name} />}
      {!hosted && (
        <>
          {status === "old" && (
            <T style={rows.meta}>
              This server is too old for quiet times and pauses. Update it to use them.
            </T>
          )}
          {data && status !== "old" && (
            <>
              <Section title="Notify me when" off={off}>
                <SwitchRow
                  label="Notifications from this server"
                  on={server.push}
                  onChange={(push) => servers.setPush(origin, push)}
                />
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
                {device && notifying(device) && server.push && status === "ok" && <Test />}
              </Section>
              <QuietSection
                settings={data.settings}
                now={props.now}
                name={props.name}
                off={off}
                save={save}
                edit={props.editWindow}
              />
              {device && (
                <SharedSections
                  data={data}
                  device={device}
                  name={props.name}
                  off={off}
                  save={save}
                  openKey={props.openKey}
                  openLanguages={props.openLanguages}
                  askMic={() => void askMic()}
                />
              )}
            </>
          )}
        </>
      )}
      <Remove server={origin} name={server.name} device={props.name} removed={props.removed} />
    </>
  )
}

// A test reaches only this device.
function Test() {
  const { origin, settings } = useHub()
  const server = useServers().entry(origin)?.server
  const [sent, setSent] = useState<string | null>(null)
  const test = async () => {
    try {
      if (server) await register(server)
      const failed = await settings.testPush(await pushToken())
      const at = clock(new Date().toISOString())
      setSent(failed ?? `Sent at ${at}. Did it not appear? Check Focus in iOS.`)
    } catch (error) {
      setSent((error as Error).message)
    }
  }
  return (
    <Row
      label="Test notification"
      note={sent ?? "Arrives even during quiet times"}
      value={sent ? "Send again" : "Send"}
      onPress={() => void test()}
    />
  )
}

function SignIn({ origin, name }: { origin: string; name: string }) {
  const { session } = useHub()
  const servers = useServers()
  const signedIn = !!servers.entry(origin)?.signedIn
  const [since, setSince] = useState<number>()
  const [asking, setAsking] = useState(false)
  const { busy, error, start } = useSignIn(origin, () => servers.signedIn(origin))
  useEffect(() => {
    if (signedIn) void session?.since().then(setSince)
  }, [session, signedIn])
  return (
    <>
      <Section title="Sign-in">
        {signedIn ? (
          <>
            <Row
              label={`Signed in on this ${name}`}
              {...(since ? { note: `Until ${lastDay(since)} at the latest` } : {})}
            />
            <Row label="Sign out" danger onPress={() => setAsking(true)} />
          </>
        ) : (
          <Row
            label={busy ? "Signing in" : "Sign in"}
            {...(error ? { note: error } : {})}
            onPress={() => void start()}
          />
        )}
      </Section>
      {asking && (
        <BottomSheet title={`Sign out on this ${name}?`} onClose={() => setAsking(false)}>
          <T style={styles.said}>Your threads stay on the server. Your agents stay connected.</T>
          <Action
            label="Sign out"
            onPress={() => {
              setAsking(false)
              void servers.signOut(origin)
            }}
          />
          <Action quiet label="Stay signed in" onPress={() => setAsking(false)} />
        </BottomSheet>
      )}
    </>
  )
}

function Remove(props: { server: string; name: string; device: string; removed: () => void }) {
  const { tray } = useHub()
  const servers = useServers()
  const [asking, setAsking] = useState(false)
  const unsent = useStore(tray).filter((e) => e.state === "unsent").length
  const remove = async () => {
    setAsking(false)
    props.removed()
    await servers.remove(props.server)
  }
  return (
    <>
      <View style={rows.section}>
        <Row label="Remove server" danger onPress={() => setAsking(true)} />
      </View>
      {asking && (
        <BottomSheet title={`Remove ${props.name}?`} onClose={() => setAsking(false)}>
          <T style={styles.said}>
            Its threads stay on the server. This {props.device} forgets the address and gets no more
            notifications from it.
          </T>
          {unsent > 0 && (
            <T>
              {unsent === 1
                ? "1 message was never sent. It will be deleted."
                : `${unsent} messages were never sent. They will be deleted.`}
            </T>
          )}
          <Action label="Remove server" onPress={() => void remove()} />
          <Action quiet label="Keep it" onPress={() => setAsking(false)} />
        </BottomSheet>
      )}
    </>
  )
}
