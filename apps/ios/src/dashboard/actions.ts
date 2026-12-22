// Snooze and Archive from a swipe or a menu: the native sheet over the core's actions and times.
import type { Workstream } from "@status-hub/contract"
import { type ShelfAction, sayTime, shelfChoices, snoozeTimes } from "@status-hub/core"
import { router } from "expo-router"
import { ActionSheetIOS } from "react-native"
import type { Hub } from "../ui/hub.tsx"

export const shelve = (hub: Hub, id: string, action: ShelfAction, until?: string) =>
  hub.shelf.shelve(id, action, until, hub.home.refresh)

export function chooseSnooze(hub: Hub, id: string, after?: () => void) {
  const times = snoozeTimes(new Date())
  const labels = times.map((t) => `${t.label} · ${sayTime(t.at)}`)
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: "Snooze until",
      options: [...labels, "Pick a time…", "Cancel"],
      cancelButtonIndex: labels.length + 1,
    },
    async (index) => {
      const time = times[index]
      if (index === labels.length) router.push({ pathname: "/snooze", params: { id } })
      if (time && (await shelve(hub, id, "snooze", time.at.toISOString()))) after?.()
    },
  )
}

// A page's menu: what can be done with it now.
export function pageMenu(
  hub: Hub,
  workstream: Workstream,
  { reload, after }: { reload: () => void; after: () => void },
) {
  const { features } = hub.home.getSnapshot()
  const items: [string, () => void][] = [["Reload page", reload]]
  if (features.shelf) {
    const choices = shelfChoices(workstream)
    const back = (action: "end" | "restore") => () => void shelve(hub, workstream.id, action)
    items.push([choices.snooze, () => chooseSnooze(hub, workstream.id, after)])
    if (choices.end) items.push(["End snooze", back("end")])
    if (choices.restore) items.push(["Restore", back("restore")])
    if (choices.archive) {
      items.push([
        "Archive",
        async () => {
          if (await shelve(hub, workstream.id, "archive")) after()
        },
      ])
    }
  }
  ActionSheetIOS.showActionSheetWithOptions(
    { options: [...items.map(([label]) => label), "Cancel"], cancelButtonIndex: items.length },
    (index) => items[index]?.[1](),
  )
}
