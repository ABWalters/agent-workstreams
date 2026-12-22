// What each bridge request does. There is deliberately no request that opens a URL or reads the
// keychain.
import * as Haptics from "expo-haptics"
import { Alert } from "react-native"
import {
  type BridgeReply,
  type BridgeRequest,
  reply,
} from "../../../../packages/contract/src/bridge.ts"
import { pushToken } from "./push.ts"

const PLAY = {
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
}

function confirmChange(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert("Change hub address?", "You will need to type the new address.", [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: "Change", style: "destructive", onPress: () => resolve(true) },
    ])
  })
}

export async function perform(
  request: BridgeRequest,
  changeHub: () => Promise<void>,
): Promise<BridgeReply> {
  try {
    if (request.type === "haptics.play") {
      await PLAY[request.payload.kind]()
    } else if (request.type === "push.register") {
      return reply(request.id, "ok", { token: await pushToken() })
    } else if (await confirmChange()) {
      await changeHub()
    }
    return reply(request.id, "ok")
  } catch (error) {
    return reply(request.id, "error", { message: (error as Error).message })
  }
}
