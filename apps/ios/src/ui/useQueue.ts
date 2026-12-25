// The previous and next thread around the one shown, in the core's one queue over every server.
import { createQueuePlace, queueEntries, splitKey, threadKey } from "@threadwrangler/core"
import { useMemo } from "react"
import { useServersHome } from "./servers.tsx"

export function useQueue(server: string, id: string) {
  const state = useServersHome()
  const key = threadKey(server, id)
  const place = useMemo(() => createQueuePlace(key), [key])
  const { previous, next } = place(queueEntries(state, key), state.picked)
  const at = (found: string | null) => (found ? splitKey(found) : null)
  return { previous: at(previous), next: at(next) }
}
