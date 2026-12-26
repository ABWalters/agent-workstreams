// The native "Start a thread" composer, over the core's controller. The server comes with the
// session chosen. With `retry` it only picks another session for a request that did not get through.
import { router, useLocalSearchParams } from "expo-router"
import { useEffect, useMemo, useState } from "react"
import { StyleSheet } from "react-native"
import { deviceStorage } from "../native/storage.ts"
import { useEach } from "../ui/hub.tsx"
import { KeyboardScrollView } from "../ui/KeyboardScrollView.tsx"
import { SessionList } from "../ui/SessionList.tsx"
import { StartForm } from "../ui/StartForm.tsx"
import { HubScope, useServers } from "../ui/servers.tsx"
import { color } from "../ui/theme.ts"

// The server last started on.
const LAST = "start-server"

export default function Start() {
  const params = useLocalSearchParams<{ retry?: string; server?: string }>()
  const { retry } = params
  const servers = useServers()
  const can = useMemo(
    () => servers.entries.filter((e) => e.signedIn && !e.hub.hosted),
    [servers.entries],
  )
  const [origin, setOrigin] = useState(() => {
    const wanted = params.server ?? deviceStorage.get(LAST)
    return (can.find((e) => e.server.origin === wanted) ?? can[0])?.server.origin
  })
  const current = can.find((e) => e.server.origin === origin)
  const [picking, setPicking] = useState(false)
  const starts = useEach(useMemo(() => can.map((e) => e.hub.start), [can]))
  useEffect(() => {
    for (const e of can) void e.hub.start.load()
  }, [can])
  if (!current || !origin) return null
  // A retry stays on the server that has the request.
  const offered = retry ? [current] : can
  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      style={styles.screen}
    >
      {retry || picking ? (
        <SessionList
          servers={offered.map((e) => ({
            origin: e.server.origin,
            name: e.server.name,
            sessions: starts[can.indexOf(e)]?.sessions ?? [],
          }))}
          without={
            retry ? [] : servers.entries.filter((e) => e.hub.hosted).map((e) => e.server.name)
          }
          onPick={async (server, s) => {
            const hub = can.find((e) => e.server.origin === server)?.hub
            if (!hub) return
            if (!retry) {
              // What was typed goes with the choice.
              const typed = current.hub.start.getSnapshot().draft.text
              if (hub !== current.hub && typed && !hub.start.getSnapshot().draft.text) {
                hub.start.setText(typed)
                current.hub.start.setText("")
              }
              hub.start.pick(s.id)
              deviceStorage.set(LAST, server)
              setOrigin(server)
              setPicking(false)
              return
            }
            const request = hub.home.getSnapshot().requests.find((r) => r.id === retry)
            if (request) await hub.requests.retry(request, hub.home.refresh, s.id)
            hub.home.refresh()
            router.back()
          }}
        />
      ) : (
        <HubScope key={origin} server={origin}>
          <StartForm
            {...(servers.entries.length > 1 ? { server: current.server.name } : {})}
            onPick={() => setPicking(true)}
          />
        </HubScope>
      )}
    </KeyboardScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { backgroundColor: color.background },
  content: { padding: 16, gap: 14 },
})
