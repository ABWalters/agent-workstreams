// The previous and next workstream around the one shown, by the core's queue.
import { createQueuePlace } from "@status-hub/core"
import { useMemo } from "react"
import { useHub, useStore } from "./hub.tsx"

export function useQueue(id: string) {
  const hub = useHub()
  const state = useStore(hub.home)
  const place = useMemo(() => createQueuePlace(id), [id])
  return place(state.all, state.picked)
}
