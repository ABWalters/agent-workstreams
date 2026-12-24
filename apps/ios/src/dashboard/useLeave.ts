// Tells the hub the user left a page, so a finished one they read is archived, with Undo.
import { useEffect, useRef } from "react"
import { useHub } from "../ui/hub.tsx"
import { useWide } from "./useWide.ts"

export function useLeave(id: string | null): void {
  const hub = useHub()
  const wide = useWide()
  const now = useRef(wide)
  now.current = wide
  useEffect(() => {
    if (!id) return
    const shownWide = now.current
    return () => {
      // A rotation only draws the same page in the other layout.
      if (now.current === shownWide) void hub.shelf.leave(id, () => void hub.home.refresh())
    }
  }, [id, hub])
}
