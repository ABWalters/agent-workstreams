// Notifications on this device: its permission, whether the user turned them on here, and its
// Expo push token. Off until the user turns them on; only then is iOS asked.
import Constants from "expo-constants"
import * as Notifications from "expo-notifications"
import Storage from "expo-sqlite/kv-store"

const ON = "push-on"

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export type Permission = "granted" | "denied" | "undetermined"

export async function permission(): Promise<Permission> {
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return "granted"
  return current.canAskAgain ? "undetermined" : "denied"
}

export const turnedOff = () => Storage.getItemSync(ON) !== "1"

async function token(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId
  if (typeof projectId !== "string") throw new Error("this build has no EAS project id")
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data
}

// The token, only if notifications are allowed and wanted here. Never asks.
export async function pushToken(): Promise<string> {
  if (turnedOff()) throw new Error("notifications are off on this device")
  if ((await permission()) !== "granted") throw new Error("notifications are not allowed")
  return token()
}

async function tell(origin: string, method: "POST" | "DELETE", value: string): Promise<void> {
  const res = await fetch(`${origin}/api/push/tokens`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: value }),
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`the server answered HTTP ${res.status}`)
}

// Best effort, on connecting to a hub: it must not depend on a page being opened.
export async function register(origin: string): Promise<void> {
  // An "off" the hub missed, or a registration from when on was the default, is withdrawn.
  if (turnedOff()) {
    await unregister(origin)
    return
  }
  try {
    await tell(origin, "POST", await pushToken())
  } catch {
    // Off, not allowed, no project id or no hub: the next connection tries again.
  }
}

// The user's "on": asks iOS the first time. Throws why it did not work.
export async function turnOn(origin: string): Promise<void> {
  Storage.setItemSync(ON, "1")
  if ((await permission()) === "undetermined") await Notifications.requestPermissionsAsync()
  if ((await permission()) === "granted") await tell(origin, "POST", await token())
}

// The user's "off", remembered so connecting does not register again.
export async function turnOff(origin: string): Promise<void> {
  Storage.setItemSync(ON, "0")
  if (!(await unregister(origin))) {
    throw new Error(
      "Off here. The server did not answer, so it is told when you next open the app.",
    )
  }
}

// Best effort; false when the hub could not be told. Also used before the hub address is forgotten.
export async function unregister(origin: string): Promise<boolean> {
  try {
    if ((await permission()) !== "granted") return true
    await tell(origin, "DELETE", await token())
    return true
  } catch {
    return false
  }
}
