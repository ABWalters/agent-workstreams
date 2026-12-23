// Snooze and Archive from a swipe or a menu: the native sheet over the core's actions and times.
import { UNTIL_REPLY, type Workstream } from "@status-hub/contract"
import {
  REPLY_CHOICE,
  type ShelfAction,
  sayTime,
  shelfChoices,
  snoozeTimes,
} from "@status-hub/core"
import { router } from "expo-router"
import { ActionSheetIOS } from "react-native"
import type { Hub } from "../ui/hub.tsx"

export const shelve = (hub: Hub, id: string, action: ShelfAction, until?: string) =>
  hub.shelf.shelve(id, action, until, hub.home.refresh)

export function chooseSnooze(hub: Hub, id: string, after?: () => void) {
  const times = snoozeTimes(new Date())
  const labels = times.map((t) => `${t.label} · ${sayTime(t.at)}`)
  const pick = labels.length + 1
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: "Snooze",
      options: [...labels, REPLY_CHOICE, "Pick a time…", "Cancel"],
      cancelButtonIndex: pick + 1,
    },
    async (index) => {
      const until = index === labels.length ? UNTIL_REPLY : times[index]?.at.toISOString()
      if (index === pick) router.push({ pathname: "/snooze", params: { id } })
      if (until && (await shelve(hub, id, "snooze", until))) after?.()
    },
  )
}

// A page's menu: what can be done with it now.
export function pageMenu(
  hub: Hub,
  workstream: Workstream,
  { reload, after }: { reload: () => void; after: () => void },
) {
  const choices = shelfChoices(workstream)
  const back = (action: "end" | "restore") => () => void shelve(hub, workstream.id, action)
  const items: [string, () => void][] = [
    ["Reload page", reload],
    [choices.snooze, () => chooseSnooze(hub, workstream.id, after)],
  ]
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
  ActionSheetIOS.showActionSheetWithOptions(
    { options: [...items.map(([label]) => label), "Cancel"], cancelButtonIndex: items.length },
    (index) => items[index]?.[1](),
  )
}
