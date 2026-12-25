// The ⋯ menu of Home and the unread activity the bell counts.
import { activityRows, markAllSeen } from "@threadwrangler/core"
import { router } from "expo-router"
import { ActionSheetIOS } from "react-native"
import type { Hub } from "../ui/hub.tsx"

export function homeMenu(hub: Hub, settings: () => void = () => router.push("/settings")) {
  const state = hub.home.getSnapshot()
  const items: [string, () => void][] = [
    ["Snoozed", () => hub.home.navigate("#snoozed")],
    ["Archived", () => hub.home.navigate("#archived")],
    [
      "Mark all seen",
      () =>
        void markAllSeen(hub.ports.transport, activityRows(state.all)).then(
          hub.home.refresh,
          (error: Error) => hub.notices.notify({ text: error.message }),
        ),
    ],
  ]
  items.push(["Settings", settings])
  ActionSheetIOS.showActionSheetWithOptions(
    { options: [...items.map(([label]) => label), "Cancel"], cancelButtonIndex: items.length },
    (index) => items[index]?.[1](),
  )
}
