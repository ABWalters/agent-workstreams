// The servers, and how each one is.
import { clock, type ServerState } from "@threadwrangler/core"
import { router } from "expo-router"
import { useServers, useServersHome } from "../servers.tsx"
import { useSignIn } from "../signin/useSignIn.ts"
import { Row, Section } from "./pieces.tsx"

export function stateNote({ state, readAt }: ServerState): string {
  if (state === "ok") return "Connected"
  if (state === "loading") return "Connecting"
  if (state === "signedOut") return "Sign-in ended"
  if (state === "outdated") return "Update the server"
  return readAt ? `Offline since ${clock(new Date(readAt).toISOString())}` : "Offline"
}

export function ServerList({ open }: { open: (server: string) => void }) {
  const { entries } = useServers()
  const { servers } = useServersHome()
  return (
    <Section title="Servers">
      {entries.map(({ server, label }) => {
        const state = servers.find((s) => s.origin === server.origin)
        const row = {
          label: label.name,
          server: server.origin,
          note: state ? stateNote(state) : "",
          onPress: () => open(server.origin),
        }
        return state?.state === "signedOut" ? (
          <SignedOut key={server.origin} {...row} origin={server.origin} />
        ) : (
          <Row key={server.origin} {...row} />
        )
      })}
      <Row label="Add a server" value="＋" onPress={() => router.push("/add")} />
    </Section>
  )
}

function SignedOut(props: {
  origin: string
  server: string
  label: string
  note: string
  onPress: () => void
}) {
  const servers = useServers()
  const { error, start } = useSignIn(props.origin, () => servers.signedIn(props.origin))
  return (
    <Row
      label={props.label}
      server={props.server}
      note={error ?? props.note}
      onPress={props.onPress}
      action={{ label: "Sign in", onPress: () => void start() }}
    />
  )
}
