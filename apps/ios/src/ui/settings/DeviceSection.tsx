// This device alone: whether it gets notifications, and a test that reaches only it.
import { clock, type SettingsController } from "@threadwrangler/core"
import { useState } from "react"
import { pushToken, register } from "../../native/push.ts"
import { Row, Section, SwitchRow } from "./pieces.tsx"
import type { Device } from "./useDevice.ts"

const PERMISSION = {
  granted: "Allowed by iOS",
  denied: "Blocked in iOS Settings",
  undetermined: "iOS has not asked you yet",
}

export function DeviceSection(props: {
  device: Device
  name: string
  origin: string
  offline: boolean
  canTest: boolean
  set: (on: boolean) => void
  settings: SettingsController
}) {
  const { device } = props
  const [sent, setSent] = useState<string | null>(null)
  const on = device.push === "granted" && !device.off
  const test = async () => {
    try {
      await register(props.origin)
      const failed = await props.settings.testPush(await pushToken())
      const at = clock(new Date().toISOString())
      setSent(failed ?? `Sent at ${at}. Did it not appear? Check Focus in iOS.`)
    } catch (error) {
      setSent((error as Error).message)
    }
  }
  return (
    <Section title={`This ${props.name}`}>
      <SwitchRow
        label="Notifications"
        note={PERMISSION[device.push]}
        on={on}
        disabled={props.offline || device.push === "denied"}
        onChange={props.set}
      />
      {props.canTest && on && !props.offline && (
        <Row
          label="Test notification"
          note={sent ?? "Arrives even during quiet times"}
          value={sent ? "Send again" : "Send"}
          onPress={() => void test()}
        />
      )}
    </Section>
  )
}
