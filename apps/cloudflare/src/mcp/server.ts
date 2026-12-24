// The hosted MCP adapter: the shared MCP server and `answers` event over the hub in the Durable
// Object. The caller has already been authenticated; `principal` is who that was.
import { createMcpHandler } from "@modelcontextprotocol/server"
import { createEvents, createMcpServer, type McpOptions, type Timing } from "@status-hub/mcp"
import type { Hub } from "@status-hub/rules"

export type HubMcpOptions = Pick<McpOptions, "prompts" | "card" | "readAsset"> & {
  pageUrl: (workstream: string) => string
  // A subscription asked for events, so it is still there.
  heard: (workstream: string, session: string) => void
  timing?: Timing
}

export function createHubMcp(hub: Hub, options: HubMcpOptions) {
  // The hub, noting each time a subscription asks.
  const source = {
    get: (id: string) => hub.get(id),
    listen: hub.listen.bind(hub),
    unlisten: hub.unlisten.bind(hub),
    listenerIds: hub.listenerIds.bind(hub),
    subscribe: hub.subscribe.bind(hub),
    answersAfter: ((workstream, session, cursor, opts) => {
      options.heard(workstream, session)
      return hub.answersAfter(workstream, session, cursor, opts)
    }) as Hub["answersAfter"],
  }
  const events = createEvents(source, options.timing, (ctx) => ctx.http?.authInfo?.clientId ?? null)
  const handler = createMcpHandler(async () => createMcpServer(hub, { ...options, events }))
  return (request: Request, principal: string): Promise<Response> =>
    handler.fetch(request, {
      // The token was checked by the Worker and stays there; only the identity travels.
      authInfo: { token: "", clientId: principal, scopes: ["hub"] },
    })
}
