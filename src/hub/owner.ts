// The root session of a caller: the session with no parent, found by walking parentID up through
// the local OpenCode server. A workstream is owned by its root, so answers reach the main chat even
// when a subagent made it. Parents never change, so each lookup is cached.
import { type OpenCodeClient, openCodeClient } from "./wake.ts"

export type RootOf = (session: string) => Promise<string>

const MAX_DEPTH = 32

export function openCodeRoots(env: NodeJS.ProcessEnv = process.env): RootOf {
  const parents = new Map<string, string | undefined>()

  const parentOf = async (client: OpenCodeClient, session: string) => {
    if (!parents.has(session)) {
      const info = await client.session.get({ sessionID: session })
      parents.set(session, info.parentID ?? undefined)
    }
    return parents.get(session)
  }

  return async (session) => {
    const client = await openCodeClient(env)
    if (!client) throw new Error("no healthy local OpenCode server is registered")
    let current = session
    for (let depth = 0; depth < MAX_DEPTH; depth++) {
      const parent = await parentOf(client, current)
      if (!parent) return current
      current = parent
    }
    throw new Error(`the parent chain of ${session} is deeper than ${MAX_DEPTH}`)
  }
}

export type SessionInfo = { title: string; directory: string }
export type SessionInfoOf = (session: string) => Promise<SessionInfo | undefined>

// Titles change, so a lookup is kept for this long before OpenCode is asked again.
const SESSION_TTL_MS = 10 * 60 * 1000

// The title and directory of a session, from the local OpenCode server. A failed lookup returns the
// last good answer if there is one, otherwise undefined: the caller then shows a short id.
export function openCodeSessionInfo(
  env: NodeJS.ProcessEnv = process.env,
  now: () => number = Date.now,
): SessionInfoOf {
  const cache = new Map<string, { info: SessionInfo; at: number }>()
  return async (session) => {
    const hit = cache.get(session)
    if (hit && now() - hit.at < SESSION_TTL_MS) return hit.info
    try {
      const client = await openCodeClient(env)
      if (!client) return hit?.info
      const found = await client.session.get({ sessionID: session })
      const info = { title: found.title ?? "", directory: found.location?.directory ?? "" }
      cache.set(session, { info, at: now() })
      return info
    } catch {
      return hit?.info
    }
  }
}
