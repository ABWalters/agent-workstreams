// What only this device knows: its notification and microphone permissions and its own "off".
// Read again when the app comes back, since iOS Settings may have changed them.
import { AudioModule } from "expo-audio"
import { useCallback, useEffect, useState } from "react"
import { AppState } from "react-native"
import { type Permission, permission, turnedOff, turnOff, turnOn } from "../../native/push.ts"

export type Device = { push: Permission; off: boolean; mic: Permission }

async function read(): Promise<Device> {
  const mic = await AudioModule.getRecordingPermissionsAsync()
  return {
    push: await permission(),
    off: turnedOff(),
    mic: mic.granted ? "granted" : mic.canAskAgain ? "undetermined" : "denied",
  }
}

export function useDevice(origin: string, failed: (why: string) => void) {
  const [device, setDevice] = useState<Device | null>(null)
  const refresh = useCallback(() => void read().then(setDevice), [])
  useEffect(() => {
    refresh()
    const listening = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh()
    })
    return () => listening.remove()
  }, [refresh])
  const set = async (on: boolean) => {
    try {
      await (on ? turnOn(origin) : turnOff(origin))
    } catch (error) {
      failed((error as Error).message)
    }
    refresh()
  }
  const askMic = async () => {
    await AudioModule.requestRecordingPermissionsAsync()
    refresh()
  }
  return { device, set, askMic }
}
