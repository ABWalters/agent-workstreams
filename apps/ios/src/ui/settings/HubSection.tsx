// Which hub this is, and on a hosted one the sign-in on this device.
import { useEffect, useState } from "react"
import { Platform } from "react-native"
import { hubName, lastDay } from "../../logic/hubs.ts"
import { OFFICIAL } from "../../native/official.ts"
import { useHub } from "../hub.tsx"
import { T } from "../kit.tsx"
import { Action, BottomSheet, styles } from "../signin/kit.tsx"
import { Row, Section } from "./pieces.tsx"

export function HubSection({ connected }: { connected: boolean }) {
  const hub = useHub()
  const device = Platform.OS === "ios" && Platform.isPad ? "iPad" : "iPhone"
  const [since, setSince] = useState<number>()
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    void hub.session?.since().then(setSince)
  }, [hub.session])
  const own = hub.origin !== OFFICIAL
  const state = !connected ? "Not connected" : "Connected"
  const note = !own ? state : `Your own, ${hub.hosted ? state.toLowerCase() : "no sign-in"}`
  return (
    <>
      <Section title="Server">
        <Row
          label={hubName(hub.origin, OFFICIAL)}
          note={note}
          value="Change"
          onPress={() => void hub.change()}
        />
      </Section>
      {hub.hosted && (
        <Section title="Sign-in">
          <Row
            label={`Signed in on this ${device}`}
            {...(since ? { note: `Until ${lastDay(since)} at the latest` } : {})}
          />
          <Row label="Sign out" danger onPress={() => setAsking(true)} />
        </Section>
      )}
      {asking && (
        <BottomSheet title={`Sign out on this ${device}?`} onClose={() => setAsking(false)}>
          <T style={styles.said}>Your threads stay on the server. Your agents stay connected.</T>
          <Action label="Sign out" onPress={() => void hub.signOut()} />
          <Action quiet label="Stay signed in" onPress={() => setAsking(false)} />
        </BottomSheet>
      )}
    </>
  )
}
