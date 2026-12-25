// The previous and next thread around the one shown, in the core's one queue over every server.
import { queueEntries, splitKey, threadKey } from "@threadwrangler/core"
import { useServers, useServersHome } from "./servers.tsx"

export function useQueue(server: string, id: string) {
  const { queue } = useServers()
  const state = useServersHome()
  const key = id ? threadKey(server, id) : ""
  const { previous, next } = queue.around(key, queueEntries(state, key), state.picked)
  const at = (found: string | null) => (found ? splitKey(found) : null)
  return { previous: at(previous), next: at(next) }
}
