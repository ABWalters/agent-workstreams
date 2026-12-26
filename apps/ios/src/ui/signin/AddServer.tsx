// Adding a server: its address, its sign-in where it asks for one, then what to call it. Also the
// first screen of an app with none.
import { addressName, NAME_MAX, type SavedServer } from "@threadwrangler/core"
import { useState } from "react"
import { StyleSheet, Switch, TextInput, View } from "react-native"
import { OFFICIAL } from "../../native/official.ts"
import { serverId } from "../../native/push.ts"
import { T } from "../kit.tsx"
import { useServers } from "../servers.tsx"
import { color, font, pt } from "../theme.ts"
import { Action, Found, Link, Screen, styles, Title } from "./kit.tsx"
import { OwnServer } from "./OwnServer.tsx"
import { useSignIn } from "./useSignIn.ts"
import { Welcome } from "./Welcome.tsx"

type Step =
  | { at: "welcome" }
  | { at: "address" }
  | { at: "signIn"; origin: string }
  | { at: "name"; origin: string; hosted: boolean }

// The first part of a host name, as a start: "workshop.example.net" reads "Workshop".
function suggested(origin: string): string {
  const host = addressName(origin, OFFICIAL)
  const first = host.split(/[.:]/)[0] ?? ""
  return /^[a-z][a-z0-9-]*$/i.test(first) ? first.charAt(0).toUpperCase() + first.slice(1) : host
}

export function AddServer({ onDone }: { onDone?: () => void }) {
  const { add, entries } = useServers()
  const official = OFFICIAL && !entries.some((e) => e.server.origin === OFFICIAL) ? OFFICIAL : null
  const first = entries.length === 0
  const [step, setStep] = useState<Step>({ at: first && official ? "welcome" : "address" })
  const save = async (server: SavedServer) => {
    await add(server)
    onDone?.()
  }
  const officially = () =>
    void save({ origin: OFFICIAL ?? "", hosted: true, name: "Official server", push: true })

  if (step.at === "welcome" && official) {
    return (
      <Welcome
        official={official}
        onSignedIn={officially}
        onOwn={() => setStep({ at: "address" })}
      />
    )
  }
  if (step.at === "signIn") {
    return (
      <SignIn
        origin={step.origin}
        onSignedIn={() =>
          step.origin === OFFICIAL
            ? officially()
            : setStep({ at: "name", origin: step.origin, hosted: true })
        }
        onOther={() => setStep({ at: "address" })}
      />
    )
  }
  if (step.at === "name") {
    return <Name {...step} onAdd={save} onOther={() => setStep({ at: "address" })} />
  }
  const back = first && official ? () => setStep({ at: "welcome" }) : onDone
  return (
    <OwnServer
      first={first}
      onBack={back}
      onFound={(origin, kind) =>
        setStep(
          kind === "hosted" ? { at: "signIn", origin } : { at: "name", origin, hosted: false },
        )
      }
    />
  )
}

// Its sign-in pages open by themselves.
function SignIn(props: { origin: string; onSignedIn: () => void; onOther: () => void }) {
  const { busy, error, start } = useSignIn(props.origin, props.onSignedIn, true)
  return (
    <Screen
      foot={
        <>
          <Action label="Sign in" off={busy} onPress={() => void start()} />
          <Link label="Use another address" onPress={props.onOther} />
        </>
      }
    >
      <Title then="Sign in on its own page.">Found your server.</Title>
      <Found name={addressName(props.origin, OFFICIAL)}>The app never sees your code.</Found>
      {error && <T style={styles.said}>{error}</T>}
    </Screen>
  )
}

function Name(props: {
  origin: string
  hosted: boolean
  onAdd: (server: SavedServer) => Promise<void>
  onOther: () => void
}) {
  const { origin, hosted } = props
  const [name, setName] = useState(() => suggested(origin))
  const [push, setPush] = useState(true)
  const [busy, setBusy] = useState(false)
  const add = async () => {
    setBusy(true)
    const id = hosted ? undefined : await serverId(origin)
    await props.onAdd({
      origin,
      hosted,
      name: name.trim() || suggested(origin),
      ...(id ? { id } : {}),
      push,
    })
  }
  return (
    <Screen
      foot={
        <>
          <Action label="Add server" off={busy} onPress={() => void add()} />
          <Link label="Use another address" onPress={props.onOther} />
        </>
      }
    >
      <Title then="What do you call it?">Found your server.</Title>
      <View style={local.field}>
        <T style={local.label}>Name</T>
        <TextInput
          style={local.input}
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          accessibilityLabel="Name"
        />
        <T style={styles.said}>Shown on its threads and notifications.</T>
      </View>
      {!hosted && (
        <>
          <Found name={addressName(origin, OFFICIAL)}>
            It has no sign-in. Anyone who can reach this address can read your threads and answer
            for you. Keep it on a private network.
          </Found>
          <View style={local.row}>
            <T style={local.label}>Notifications from this server</T>
            <Switch
              accessibilityLabel="Notifications from this server"
              value={push}
              onValueChange={setPush}
              trackColor={{ true: color.primary, false: color.borderStrong }}
            />
          </View>
        </>
      )}
    </Screen>
  )
}

const local = StyleSheet.create({
  field: { gap: 7 },
  label: { fontFamily: font.medium },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: color.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontFamily: font.sans,
    fontSize: pt(17),
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
})
