// Notifications on this device: its permission, whether the user turned them on here, and its
// Expo push token. Off until the user turns them on; only then is iOS asked.
import Constants from "expo-constants"
import * as Notifications from "expo-notifications"
import Storage from "expo-sqlite/kv-store"
import { createForgotten } from "../logic/forgotten.ts"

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

async function tell(
  origin: string,
  method: "POST" | "DELETE",
  value: string,
  // What this phone calls the server: the title of its notifications.
  name?: string,
): Promise<void> {
  const res = await fetch(`${origin}/api/push/tokens`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: value, ...(name ? { name } : {}) }),
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`the server answered HTTP ${res.status}`)
}

// A server this phone talks to, as far as notifications go. `push` is off where the user wants
// none from that one.
export type Notifying = { origin: string; name: string; push: boolean }

// Best effort, on connecting to a server: it must not depend on a page being opened.
export async function register(server: Notifying): Promise<void> {
  // An "off" the server missed, or a registration from when on was the default, is withdrawn.
  if (turnedOff() || !server.push) {
    await unregister(server.origin)
    return
  }
  try {
    await tell(server.origin, "POST", await pushToken(), server.name)
  } catch {
    // Off, not allowed, no project id or no server: the next connection tries again.
  }
}

// The user's "on": asks iOS the first time. Throws why it did not work.
export async function turnOn(servers: Notifying[]): Promise<void> {
  Storage.setItemSync(ON, "1")
  if ((await permission()) === "undetermined") await Notifications.requestPermissionsAsync()
  if ((await permission()) !== "granted") return
  const value = await token()
  const told = await Promise.allSettled(
    servers.filter((s) => s.push).map((s) => tell(s.origin, "POST", value, s.name)),
  )
  if (told.some((t) => t.status === "rejected")) {
    throw new Error("A server did not answer. It is told when you next open the app.")
  }
}

// The user's "off", remembered so connecting does not register again.
export async function turnOff(servers: Notifying[]): Promise<void> {
  Storage.setItemSync(ON, "0")
  const told = await Promise.all(servers.map((s) => unregister(s.origin)))
  if (told.includes(false)) {
    throw new Error("Off here. A server did not answer, so it is told when you next open the app.")
  }
}

// Best effort; false when the server could not be told. Also used before an address is forgotten.
export async function unregister(origin: string): Promise<boolean> {
  try {
    if ((await permission()) !== "granted") return true
    await tell(origin, "DELETE", await token())
    return true
  } catch {
    return false
  }
}

export const forgotten = createForgotten(
  { get: (key) => Storage.getItemSync(key), set: (key, value) => Storage.setItemSync(key, value) },
  unregister,
)

// The id a server gives itself; none from a hosted or an older one.
export async function serverId(origin: string): Promise<string | undefined> {
  try {
    const res = await fetch(`${origin}/api/server`, { signal: AbortSignal.timeout(5000) })
    const { id } = (await res.json()) as { id?: unknown }
    return res.ok && typeof id === "string" ? id : undefined
  } catch {
    return undefined
  }
}
