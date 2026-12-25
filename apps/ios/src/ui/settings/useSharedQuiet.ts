// The one quiet-hours setting as the screen shows it: the first reachable server's, read from all
// of them so a difference is seen, and written to all of them.
import type { SettingsPatch } from "@threadwrangler/contract"
import { useEffect, useMemo, useState } from "react"
import { quietServer, useEach } from "../hub.tsx"
import { useServers } from "../servers.tsx"

export function useSharedQuiet() {
  const { entries, quiet } = useServers()
  const local = useMemo(() => entries.filter((e) => !e.hub.hosted), [entries])
  useEffect(() => {
    const stops = local.map((e) => e.hub.settings.connect())
    return () => {
      for (const stop of stops) stop()
    }
  }, [local])
  const states = useEach(useMemo(() => local.map((e) => e.hub.settings), [local]))
  const [, setChanges] = useState(0)
  useEffect(() => quiet.subscribe(() => setChanges((n) => n + 1)), [quiet])
  const ok = states.findIndex((s) => s.status === "ok" && s.data)
  const at =
    ok >= 0
      ? ok
      : Math.max(
          0,
          states.findIndex((s) => s.data),
        )
  const servers = local.map((e) => quietServer(e.hub))
  const names = (origins: string[]) => local.filter((e) => origins.includes(e.server.origin))
  return {
    local,
    state: states[at],
    hub: local[at]?.hub,
    save: async (patch: SettingsPatch) => {
      await quiet.save(servers, patch)
      return true
    },
    // Still to be told.
    waiting: names(local.map((e) => e.server.origin).filter(quiet.waiting)),
    differing: names(quiet.differing(servers)),
    adopt: (origin: string) => void quiet.adopt(servers, origin),
  }
}
