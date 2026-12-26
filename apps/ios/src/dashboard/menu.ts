// The ⋯ menu of Home and the unread activity the bell counts.
import { type ActivityRow, activityRows, markAllSeen } from "@threadwrangler/core"
import { router } from "expo-router"
import { ActionSheetIOS } from "react-native"
import type { useServers } from "../ui/servers.tsx"

type Servers = ReturnType<typeof useServers>

// Each server is told about its own threads.
export function markSeen(servers: Servers, rows: ActivityRow[]): void {
  for (const { server, hub } of servers.entries) {
    const own = rows.filter((row) => row.server === server.origin)
    if (!own.some((row) => row.unread)) continue
    void markAllSeen(hub.ports.transport, own).then(hub.home.refresh, (error: Error) =>
      servers.notices.notify({ text: error.message }),
    )
  }
}

export function homeMenu(servers: Servers, settings: () => void = () => router.push("/settings")) {
  const state = servers.home.getSnapshot()
  const items: [string, () => void][] = [
    ["Snoozed", () => servers.home.navigate("#snoozed")],
    ["Archived", () => servers.home.navigate("#archived")],
    ["Mark all seen", () => markSeen(servers, activityRows(state.all.filter(state.shows)))],
    ["Settings", settings],
  ]
  ActionSheetIOS.showActionSheetWithOptions(
    { options: [...items.map(([label]) => label), "Cancel"], cancelButtonIndex: items.length },
    (index) => items[index]?.[1](),
  )
}
