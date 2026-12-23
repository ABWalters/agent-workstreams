// Native choice sheets.
import { ActionSheetIOS } from "react-native"

export function choose(title: string, choices: [string, () => void][], message?: string): void {
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title,
      ...(message ? { message } : {}),
      options: [...choices.map(([label]) => label), "Cancel"],
      cancelButtonIndex: choices.length,
    },
    (index) => choices[index]?.[1](),
  )
}
