// Snooze and Archive from a swipe or a menu: the native sheet over the core's actions and times.
import { type Thread, UNTIL_REPLY } from "@threadwrangler/contract"
import {
  REPLY_CHOICE,
  type ShelfAction,
  sayTime,
  shelfChoices,
  snoozeTimes,
} from "@threadwrangler/core"
import { router } from "expo-router"
import { ActionSheetIOS } from "react-native"
import type { Head } from "../page/NativeThread.tsx"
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
      if (index === pick) router.push({ pathname: "/snooze", params: { id, server: hub.origin } })
      if (until && (await shelve(hub, id, "snooze", until))) after?.()
    },
  )
}

// A page's menu: what it is about, its earlier version, and what can be done with it now.
export function pageMenu(
  hub: Hub,
  thread: Thread,
  { reload, after, head }: { reload: () => void; after: () => void; head: Head | null },
) {
  const choices = shelfChoices(thread)
  const back = (action: "end" | "restore") => () => void shelve(hub, thread.id, action)
  const earlier: [string, () => void][] = head?.earlier
    ? [
        [
          `Earlier version (${head.earlier.blocks === 1 ? "1 block" : `${head.earlier.blocks} blocks`})`,
          head.openEarlier,
        ],
      ]
    : []
  const items: [string, () => void][] = [
    ...earlier,
    ["Reload page", reload],
    [choices.snooze, () => chooseSnooze(hub, thread.id, after)],
  ]
  if (choices.end) items.push(["End snooze", back("end")])
  if (choices.restore) items.push(["Restore", back("restore")])
  if (choices.archive) {
    items.push([
      "Archive",
      async () => {
        if (await shelve(hub, thread.id, "archive")) after()
      },
    ])
  }
  ActionSheetIOS.showActionSheetWithOptions(
    {
      ...(head && {
        title: head.owner,
        message: [head.since, head.summary].filter(Boolean).join("\n"),
      }),
      options: [...items.map(([label]) => label), "Cancel"],
      cancelButtonIndex: items.length,
    },
    (index) => items[index]?.[1](),
  )
}
