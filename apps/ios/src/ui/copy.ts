// Puts words on the clipboard and says so.
import type { Notices } from "@threadwrangler/core"
import * as Clipboard from "expo-clipboard"

export async function copyText(text: string, notices: Notices) {
  const done = await Clipboard.setStringAsync(text).catch(() => false)
  notices.notify({ text: done ? "Copied" : "Could not copy" })
}
