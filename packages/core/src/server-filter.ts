// The filter over several servers: what is ticked, what that shows, and how it reads. A choice on
// a server that is gone or signed out is ignored.
import type { HomeEntry, SessionSummary } from "@threadwrangler/contract"
import type { Narrow } from "./home-model.ts"
import type { ServerFilter, ServerState } from "./merged-home.ts"
import { splitKey, threadKey } from "./servers.ts"
import { sessionNames } from "./session-filter.ts"

export type ServerChoice = ServerState & { checked: boolean }

export type SessionChoice = SessionSummary & {
  key: string
  // The server's name while there is more than one, else null.
  server: string | null
  checked: boolean
  // Ticked because its whole server is: it cannot be unticked by itself.
  included: string | null
}

export function narrowOf(servers: ServerState[], filter: ServerFilter) {
  const several = servers.length > 1
  const whole = servers.filter((s) => filter.servers.includes(s.origin))
  const taken = new Set(whole.map((s) => s.origin))
  const picks = filter.sessions
    .map((key) => ({ key, ...splitKey(key) }))
    .filter((p) => !taken.has(p.server) && servers.some((s) => s.origin === p.server))
  const filtered = whole.length > 0 || picks.length > 0
  const keys = new Set(picks.map((p) => p.key))
  const covers = (origin: string) =>
    !filtered || taken.has(origin) || picks.some((p) => p.server === origin)
  const shows = (entry: HomeEntry & { server?: string }) => {
    const origin = entry.server ?? ""
    const owner = entry.thread.owner
    return !filtered || taken.has(origin) || (!!owner && keys.has(threadKey(origin, owner)))
  }
  const names = [
    ...whole.map((s) => s.name),
    ...servers.flatMap((s) => {
      const ids = picks.filter((p) => p.server === s.origin).map((p) => p.id)
      const known = ids.filter((id) => s.sessions.some((x) => x.id === id))
      const titles = known.map((id) => {
        const title = sessionNames([id], s.sessions)
        return several ? `${title} (${s.name})` : title
      })
      const gone = ids.filter((id) => !known.includes(id))
      return gone.length ? [...titles, sessionNames(gone, [])] : titles
    }),
  ]
  const count = whole.length + picks.length
  const label = filtered ? names.join(", ") : null
  const narrow: Narrow = {
    shows,
    where: count > 1 ? `these ${count} choices` : label,
    outside: "outside this filter",
  }
  const view = {
    filtered,
    // The choices by name, for the line that says a filter is on.
    label,
    shows,
    serverChoices: (several ? servers : []).map(
      (s): ServerChoice => ({ ...s, checked: taken.has(s.origin) }),
    ),
    sessionChoices: servers.flatMap((s) =>
      s.sessions.map((session): SessionChoice => {
        const key = threadKey(s.origin, session.id)
        const included = taken.has(s.origin) ? s.name : null
        return {
          ...session,
          key,
          server: several ? s.name : null,
          checked: !!included || keys.has(key),
          included,
        }
      }),
    ),
  }
  return { narrow, covers, view }
}
