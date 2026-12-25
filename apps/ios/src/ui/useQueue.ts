// The previous and next thread around the one shown, by the core's queue, across servers. One on a
// server that cannot be reached is stepped over.
import { createQueuePlace, entryKey, splitKey, threadKey } from "@threadwrangler/core"
import { useMemo } from "react"
import { useServersHome } from "./servers.tsx"

export function useQueue(server: string, id: string) {
  const state = useServersHome()
  const key = threadKey(server, id)
  const place = useMemo(() => createQueuePlace(key), [key])
  const down = new Set(state.down.map((s) => s.origin))
  const reachable = state.all.filter((e) => !down.has(e.server) || entryKey(e) === key)
  const { previous, next } = place(reachable, state.picked)
  const at = (found: string | null) => (found ? splitKey(found) : null)
  return { previous: at(previous), next: at(next) }
}
