// The Expo push token of this phone. The web page registers it with the hub.
import Constants from "expo-constants"
import * as Notifications from "expo-notifications"

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

async function token(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId
  if (typeof projectId !== "string") throw new Error("this build has no EAS project id")
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data
}

// Asks for permission the first time; iOS remembers the answer.
export async function pushToken(): Promise<string> {
  const current = await Notifications.getPermissionsAsync()
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted
  if (!granted) throw new Error("notifications are not allowed")
  return token()
}

// Best effort, before the hub address is forgotten.
export async function unregister(origin: string): Promise<void> {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return
    await fetch(`${origin}/api/push/tokens`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: await token() }),
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    // The hub drops the token itself once Expo reports the device gone, or makes way for newer.
  }
}
