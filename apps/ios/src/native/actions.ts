// What each bridge request does. There is deliberately no request that opens a URL or reads the
// keychain.
import * as Haptics from "expo-haptics"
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

export async function perform(request: BridgeRequest): Promise<BridgeReply> {
  try {
    if (request.type === "haptics.play") {
      await PLAY[request.payload.kind]()
    } else if (request.type === "push.register") {
      return reply(request.id, "ok", { token: await pushToken() })
    }
    return reply(request.id, "ok")
  } catch (error) {
    return reply(request.id, "error", { message: (error as Error).message })
  }
}
