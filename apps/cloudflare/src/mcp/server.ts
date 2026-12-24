// The hosted MCP adapter: the tools an agent needs for one answer round trip, plus the shared
// `answers` event. The caller has already been authenticated; `principal` is who that was.

import { createMcpHandler, McpServer } from "@modelcontextprotocol/server"
import { createEvents, type Timing } from "@status-hub/mcp"
import type { Hub } from "@status-hub/rules"
import { z } from "zod"

const SESSION_META = "ai.opencode/sessionID"
const Workstream = z.string().describe("Workstream id, for example billing-service.")

export type HubMcpOptions = {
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
  const handler = createMcpHandler(async () => createServer(hub, options, events))
  return (request: Request, principal: string): Promise<Response> =>
    handler.fetch(request, {
      // The token was checked by the Worker and stays there; only the identity travels.
      authInfo: { token: "", clientId: principal, scopes: ["hub"] },
    })
}

function createServer(hub: Hub, options: HubMcpOptions, events: ReturnType<typeof createEvents>) {
  const server = new McpServer(
    { name: "status-hub", version: "0.1.0" },
    {
      instructions:
        'Create a workstream, write its page with put_blocks, then subscribe to its "answers" event. When it fires, read the answers with get_responses.',
      extensions: [events],
    },
  )
  const text = (value: unknown) => ({
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
  })

  server.registerTool(
    "create_workstream",
    {
      description: "Create a workstream the user can reply to. Returns its page URL.",
      inputSchema: z.object({ id: Workstream, title: z.string() }),
    },
    async (input, ctx) => {
      const session = ctx.mcpReq._meta?.[SESSION_META]
      const owners = await hub.ownerFor(typeof session === "string" ? session : null)
      const created = hub.create({ ...input, ...owners })
      return text({ ...created, url: options.pageUrl(created.id) })
    },
  )
  server.registerTool(
    "list_workstreams",
    { description: "List workstreams.", inputSchema: z.object({}) },
    async () => text(hub.list().map((entry) => entry.workstream)),
  )
  server.registerTool(
    "get_page",
    {
      description: "Read a workstream's blocks (ids, kinds, MDX) and state.",
      inputSchema: z.object({ workstream: Workstream }),
    },
    async ({ workstream }) => text(hub.getPage(workstream)),
  )
  server.registerTool(
    "put_blocks",
    {
      description:
        "Create or replace blocks by id, in order. A block is GitHub-flavoured Markdown plus the hub's components (Ask, Asks, ActionRequired, Steps, Decision, Status, Notification, svg and mermaid fences). All or nothing. With reset: true the page becomes exactly these blocks.",
      inputSchema: z.object({
        workstream: Workstream,
        blocks: z.array(z.object({ id: z.string(), mdx: z.string() })).max(100),
        reset: z.boolean().optional(),
      }),
    },
    async ({ workstream, blocks, reset }) => {
      const written = hub.putBlocks(workstream, blocks, reset)
      return text({ blocks: written, url: options.pageUrl(workstream) })
    },
  )
  server.registerTool(
    "get_responses",
    {
      description: "Read the user's answers on a workstream, oldest first.",
      inputSchema: z.object({ workstream: Workstream }),
    },
    async ({ workstream }) => text(hub.responses({ workstream })),
  )
  return server
}
