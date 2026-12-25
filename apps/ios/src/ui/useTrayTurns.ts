// Draws the caller again when a send's snackbar has something new to say by time alone. It must not
// tick: each draw reaches the whole page under the snackbar.
import { pillTurn, type TrayEntry } from "@threadwrangler/core"
import { useEffect, useState } from "react"

export function useTrayTurns(trays: TrayEntry[][]): void {
  const [turns, setTurns] = useState(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn waits for the next
  useEffect(() => {
    const now = Date.now()
    const at = pillTurn(trays.flat(), now)
    if (at === null) return
    const timer = setTimeout(() => setTurns((n) => n + 1), at - now)
    return () => clearTimeout(timer)
  }, [trays, turns])
}
