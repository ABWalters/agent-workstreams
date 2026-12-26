// The top of Settings: what happens now, and the one action for it.
import {
  clock,
  quietHeadline,
  type SettingsState,
  type Headline as Words,
} from "@threadwrangler/core"
import { Linking, StyleSheet, View } from "react-native"
import { Button, T } from "../kit.tsx"
import { color, font, pt } from "../theme.ts"
import type { Device } from "./useDevice.ts"

type Action = { label: string; primary?: boolean; run: () => void }
type Shown = { title: string; sub: string; note: string; actions: Action[] }

export type HeadlineProps = {
  state: SettingsState
  device: Device | null
  name: string
  now: number
  retry: () => void
  turnOn: () => void
  act: (action: Words["actions"][number]["id"]) => void
}

function words(p: HeadlineProps): Shown | null {
  const { state, device, name } = p
  const say = (title: string, sub: string, note = "", actions: Action[] = []) => ({
    title,
    sub,
    note,
    actions,
  })
  if (state.status === "offline") {
    const read = state.readAt ? clock(new Date(state.readAt).toISOString()) : null
    return say(
      "Can’t reach your server.",
      read ? `Settings as they were at ${read}.` : "",
      "If the server is running, it still follows its rules.",
      [{ label: "Try again", primary: true, run: p.retry }],
    )
  }
  if (!device) return null
  if (device.push === "undetermined") {
    return say(
      "Know when an agent needs you.",
      "Notifications are not set up.",
      "iOS asks you once. The message never names the thread.",
      [{ label: "Turn on notifications", primary: true, run: p.turnOn }],
    )
  }
  if (device.push === "denied") {
    return say(
      "iOS is blocking notifications.",
      "Allow them in iOS Settings.",
      `This affects this ${name} only. Your quiet times still apply to your other devices.`,
      [{ label: "Open iOS Settings", primary: true, run: () => void Linking.openSettings() }],
    )
  }
  if (device.off) {
    const others = state.data?.devices ?? 0
    const still = others === 1 ? "1 other device is" : `${others} other devices are`
    return say(`Off on this ${name}.`, others ? `${still} still on.` : "", "", [
      { label: "Turn on", primary: true, run: p.turnOn },
    ])
  }
  if (state.status === "old") return say("Notifications are on.", "No quiet times yet.")
  if (!state.data) return null
  const line = quietHeadline(state.data.settings, p.now, state.data.held)
  return say(
    line.title,
    line.sub,
    line.note,
    line.actions.map((a) => ({
      label: a.label,
      ...(a.primary ? { primary: true } : {}),
      run: () => p.act(a.id),
    })),
  )
}

export function Headline(props: HeadlineProps) {
  const shown = words(props)
  if (!shown) return <T style={[styles.title, styles.muted]}>Loading…</T>
  return (
    <View style={styles.head}>
      <View accessibilityLiveRegion="polite">
        <T accessibilityRole="header" style={styles.title}>
          {shown.title} <T style={[styles.title, styles.muted]}>{shown.sub}</T>
        </T>
      </View>
      {shown.note ? <T style={styles.note}>{shown.note}</T> : null}
      {shown.actions.length > 0 && (
        <View style={styles.actions}>
          {shown.actions.map((a) => (
            <Button key={a.label} label={a.label} quiet={!a.primary} onPress={a.run} />
          ))}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  head: { gap: 10 },
  title: { fontFamily: font.serif, fontSize: pt(28), lineHeight: pt(33) },
  muted: { color: color.mutedForeground },
  note: { fontSize: pt(14), color: color.mutedForeground },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 4 },
})
