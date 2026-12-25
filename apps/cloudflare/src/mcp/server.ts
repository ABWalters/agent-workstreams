// The hosted MCP adapter: the shared MCP server and `answers` event over the hub in the Durable
// Object. The caller has already been authenticated; `principal` is who that was.
import { createMcpHandler } from "@modelcontextprotocol/server"
import {
  createEvents,
  createMcpServer,
  type McpOptions,
  type Timing,
  type ToolCall,
} from "@threadwrangler/mcp"
import type { Hub } from "@threadwrangler/rules"

export type HubMcpOptions = Pick<McpOptions, "prompts" | "card" | "readAsset"> & {
  pageUrl: (thread: string) => string
  // A subscription asked for events, so it is still there.
  heard: (thread: string, session: string) => void
  // Something a subscription asked of the hub threw.
  failed: (cause: unknown) => void
  timing?: Timing
}

export function createHubMcp(hub: Hub, options: HubMcpOptions) {
  // Reports what throws, and lets it throw.
  const watched =
    <A extends unknown[], R>(run: (...args: A) => R) =>
    (...args: A): R => {
      const report = (cause: unknown): never => {
        options.failed(cause)
        throw cause
      }
      try {
        const result = run(...args)
        return result instanceof Promise ? (result.catch(report) as R) : result
      } catch (cause) {
        return report(cause)
      }
    }
  // The hub, noting each time a subscription asks.
  const source = {
    get: watched((id: string) => hub.get(id)),
    listen: watched(hub.listen.bind(hub)),
    unlisten: watched(hub.unlisten.bind(hub)),
    listenerIds: watched(hub.listenerIds.bind(hub)),
    subscribe: hub.subscribe.bind(hub),
    note: hub.note.bind(hub),
    answersAfter: watched(((thread, session, cursor, opts) => {
      options.heard(thread, session)
      return hub.answersAfter(thread, session, cursor, opts)
    }) as Hub["answersAfter"]),
  }
  const events = createEvents(source, options.timing, (ctx) => ctx.http?.authInfo?.clientId ?? null)
  // No text of a call is kept here: only that a tool failed.
  const log = ({ ok, tool, thread }: ToolCall) => {
    if (!ok) hub.note({ event: "error", where: "tool", tool, thread: thread ?? undefined })
  }
  const handler = createMcpHandler(async () => createMcpServer(hub, { ...options, events, log }), {
    onerror: (error) => hub.note({ event: "error", where: "mcp" }, error),
  })
  return (request: Request, principal: string): Promise<Response> =>
    handler.fetch(request, {
      // The token was checked by the Worker and stays there; only the identity travels.
      authInfo: { token: "", clientId: principal, scopes: ["hub"] },
    })
}
