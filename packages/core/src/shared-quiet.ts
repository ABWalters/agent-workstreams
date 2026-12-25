// One quiet-hours setting for every server. Each keeps its own copy, so a change is written to all;
// one that cannot be reached gets it when it is back. Where they differ, the user picks one.
import type { SettingsPatch, SettingsResponse } from "@threadwrangler/contract"
import type { StoragePort } from "./ports.ts"

type Quiet = Pick<
  SettingsPatch,
  "quietDays" | "windows" | "pauseUntil" | "after" | "zoneMode" | "deviceZone"
>

const FIELDS = ["quietDays", "windows", "pauseUntil", "after", "zoneMode", "deviceZone"] as const
const KEY = "quiet-pending"

export type QuietServer = {
  origin: string
  // The server's settings as last read, or null.
  data: () => SettingsResponse | null
  // Writes to it; false when it did not take them.
  put: (patch: SettingsPatch) => Promise<boolean>
}

function pick(from: Record<string, unknown>): Quiet {
  return Object.fromEntries(
    FIELDS.filter((f) => from[f] !== undefined).map((f) => [f, from[f]]),
  ) as Quiet
}

// A pause that has run out is no pause.
function said(data: SettingsResponse, now: number): string {
  const q = pick(data.settings)
  const paused = q.pauseUntil && Date.parse(q.pauseUntil) > now
  return JSON.stringify({ ...q, pauseUntil: paused ? q.pauseUntil : null })
}

export function createSharedQuiet(storage: StoragePort, now: () => number = Date.now) {
  const read = (): Record<string, Quiet> => {
    try {
      return JSON.parse(storage.get(KEY) ?? "{}") as Record<string, Quiet>
    } catch {
      return {}
    }
  }
  const pending = read()
  const listeners = new Set<() => void>()
  const keep = () => {
    storage.set(KEY, JSON.stringify(pending))
    for (const listener of listeners) listener()
  }
  // Writes what one server is still owed.
  const flush = async (server: QuietServer) => {
    const owed = pending[server.origin]
    if (!owed) return
    // A pause that ran out while the server was away: servers refuse a time that has passed.
    const over = owed.pauseUntil && Date.parse(owed.pauseUntil) <= now()
    if (!(await server.put(over ? { ...owed, pauseUntil: null } : owed))) return
    // A later change made meanwhile is still owed.
    if (pending[server.origin] === owed) {
      delete pending[server.origin]
      keep()
    }
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    waiting: (origin: string) => origin in pending,
    flush,
    async save(servers: QuietServer[], patch: SettingsPatch): Promise<void> {
      const quiet = pick(patch)
      if (Object.keys(quiet).length > 0) {
        for (const s of servers) pending[s.origin] = { ...pending[s.origin], ...quiet }
        keep()
        await Promise.all(servers.map(flush))
      }
      // "Notify me anyway" is about this quiet time: a server that misses it is not told later.
      if (patch.skip !== undefined) {
        await Promise.all(servers.map((s) => s.put({ skip: patch.skip as boolean })))
      }
    },
    // The servers that say something else than the first; none while a change is on its way.
    differing(servers: QuietServer[]): string[] {
      const known = servers.flatMap((s) => {
        const data = s.data()
        return data && !pending[s.origin] ? [{ origin: s.origin, said: said(data, now()) }] : []
      })
      const first = known[0]?.said
      return known.some((k) => k.said !== first) ? known.map((k) => k.origin) : []
    },
    // Makes every server say what `from` says.
    async adopt(servers: QuietServer[], from: string): Promise<void> {
      const data = servers.find((s) => s.origin === from)?.data()
      if (!data) return
      const others = servers.filter((s) => s.origin !== from)
      await this.save(others, pick(data.settings))
    },
    forget(origin: string) {
      delete pending[origin]
      keep()
    },
  }
}

export type SharedQuiet = ReturnType<typeof createSharedQuiet>
