// The sessions the hub knows: owners and holders of workstreams, recipients of requests and any
// session that called the hub. The picker needs a title and folder (from the local OpenCode server,
// cached), when the session last called, and whether the server still knows it.
import { existsSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"
import { isSessionNotFoundError } from "@opencode/client"
import type { KnownSession, SessionStatus } from "@status-hub/contract"
import { writeAtomic } from "../store/store.ts"
import { type OpenCodeClient, openCodeClient } from "./wake.ts"

export type Probe = { title: string; directory: string; status: SessionStatus }
export type SessionProbe = (session: string) => Promise<Probe>

const ONLINE_TTL_MS = 5 * 60 * 1000
const UNKNOWN_TTL_MS = 30 * 1000
// A session that ended does not come back, so a gone answer is kept for good.

// Asks the local OpenCode server about a session. A session it does not know is gone; a server
// that cannot be reached leaves the last answer (or "unknown").
export function openCodeProbe(
  env: NodeJS.ProcessEnv = process.env,
  now: () => number = Date.now,
): SessionProbe {
  const cache = new Map<string, { probe: Probe; at: number }>()
  return async (session) => {
    const hit = cache.get(session)
    if (hit) {
      const age = now() - hit.at
      const ttl = hit.probe.status === "online" ? ONLINE_TTL_MS : UNKNOWN_TTL_MS
      if (hit.probe.status === "gone" || age < ttl) return hit.probe
    }
    const keep = (probe: Probe) => {
      cache.set(session, { probe, at: now() })
      return probe
    }
    try {
      const client: OpenCodeClient | undefined = await openCodeClient(env)
      if (!client) return keep(hit?.probe ?? { title: "", directory: "", status: "unknown" })
      const found = await client.session.get({ sessionID: session })
      return keep({
        title: found.title ?? "",
        directory: found.location?.directory ?? "",
        status: "online",
      })
    } catch (error) {
      if (isSessionNotFoundError(error)) {
        return keep({
          title: hit?.probe.title ?? "",
          directory: hit?.probe.directory ?? "",
          status: "gone",
        })
      }
      return keep({ ...(hit?.probe ?? { title: "", directory: "" }), status: "unknown" })
    }
  }
}

// What the hub knows about a session without asking OpenCode.
export type Candidate = { id: string; workstreams: number; lastSeen: string | null }

const WRITE_EVERY_MS = 30 * 1000

// When each session last called the hub, kept in <root>/_sessions.json (a file, not a directory,
// so the workstream listing never reads it).
export class SessionBook {
  private readonly file: string
  private readonly seenAt = new Map<string, string>()
  private written = 0

  constructor(
    root: string,
    private readonly probe: SessionProbe,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.file = join(root, "_sessions.json")
    try {
      if (existsSync(this.file)) {
        const data = JSON.parse(readFileSync(this.file, "utf8")) as Record<string, string>
        for (const [id, at] of Object.entries(data)) this.seenAt.set(id, at)
      }
    } catch {
      console.error("status-hub: could not read _sessions.json; starting without it")
    }
  }

  // A call from this session. Written at most every 30 s, so a busy agent does not rewrite the file.
  seen(session: string): void {
    this.seenAt.set(session, this.now().toISOString())
    if (this.now().getTime() - this.written < WRITE_EVERY_MS) return
    this.written = this.now().getTime()
    try {
      writeAtomic(this.file, `${JSON.stringify(Object.fromEntries(this.seenAt))}\n`)
    } catch (error) {
      console.error(`status-hub: could not write _sessions.json: ${(error as Error).message}`)
    }
  }

  lastSeen(session: string): string | null {
    return this.seenAt.get(session) ?? null
  }

  ids(): string[] {
    return [...this.seenAt.keys()]
  }

  info(session: string): Promise<Probe> {
    return this.probe(session)
  }

  // Merges the candidates (several may name one session) and asks about each once.
  async list(candidates: Candidate[]): Promise<KnownSession[]> {
    const merged = new Map<string, Candidate>()
    for (const c of candidates) {
      const seen = [c.lastSeen, this.lastSeen(c.id)]
        .filter((x): x is string => !!x)
        .sort()
        .at(-1)
      const prev = merged.get(c.id)
      merged.set(c.id, {
        id: c.id,
        workstreams: (prev?.workstreams ?? 0) + c.workstreams,
        lastSeen:
          [prev?.lastSeen ?? null, seen ?? null]
            .filter((x): x is string => !!x)
            .sort()
            .at(-1) ?? null,
      })
    }
    const sessions = await Promise.all(
      [...merged.values()].map(async (c): Promise<KnownSession> => {
        const probe = await this.probe(c.id)
        return {
          id: c.id,
          title: probe.title || `session ${c.id.slice(-6)}`,
          directory: probe.directory,
          project: probe.directory ? basename(probe.directory) : "",
          lastSeen: c.lastSeen,
          status: probe.status,
          workstreams: c.workstreams,
        }
      }),
    )
    return sessions.sort((a, b) => (b.lastSeen ?? "").localeCompare(a.lastSeen ?? ""))
  }
}
