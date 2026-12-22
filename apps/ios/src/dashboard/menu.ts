// The ⋯ menu of Home and the unread activity the bell counts.
import { activityRows, markAllSeen } from "@status-hub/core"
import { router } from "expo-router"
import { ActionSheetIOS } from "react-native"
import type { Hub } from "../ui/hub.tsx"

export function homeMenu(hub: Hub) {
  const state = hub.home.getSnapshot()
  const items: [string, () => void][] = []
  if (state.features.shelf) {
    items.push(["Snoozed", () => hub.home.navigate("#snoozed")])
    items.push(["Archived", () => hub.home.navigate("#archived")])
  }
  if (state.features.reads) {
    items.push([
      "Mark all seen",
      () =>
        void markAllSeen(hub.ports.transport, activityRows(state.all)).then(
          hub.home.refresh,
          (error: Error) => hub.notices.notify({ text: error.message }),
        ),
    ])
  }
  items.push(["Web version and settings", () => router.push("/web")])
  items.push(["Change hub address", () => void hub.change()])
  ActionSheetIOS.showActionSheetWithOptions(
    { options: [...items.map(([label]) => label), "Cancel"], cancelButtonIndex: items.length },
    (index) => items[index]?.[1](),
  )
}
