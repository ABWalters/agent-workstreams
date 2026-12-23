// The hosted MCP adapter: the tools an agent needs for one answer round trip, plus the shared
// `answers` event. The caller has already been authenticated; `principal` is who that was.

import { createMcpHandler, McpServer } from "@modelcontextprotocol/server"
import { createEvents, type Timing } from "@status-hub/mcp"
import type { AnswersService, PagesService } from "@status-hub/rules"
import { z } from "zod"

const SESSION_META = "ai.opencode/sessionID"
const Workstream = z.string().describe("Workstream id, for example billing-service.")

export type HubMcpOptions = {
  pageUrl: (workstream: string) => string
  // Called after a write that may need an alarm.
  wrote: () => Promise<void>
  timing?: Timing
}

export function createHubMcp(hub: AnswersService, pages: PagesService, options: HubMcpOptions) {
  const events = createEvents(hub, options.timing, (ctx) => ctx.http?.authInfo?.clientId ?? null)
  const handler = createMcpHandler(async () => createServer(hub, pages, options, events))
  return (request: Request, principal: string): Promise<Response> =>
    handler.fetch(request, {
      // The token was checked by the Worker and stays there; only the identity travels.
      authInfo: { token: "", clientId: principal, scopes: ["hub"] },
    })
}

function createServer(
  hub: AnswersService,
  pages: PagesService,
  options: HubMcpOptions,
  events: ReturnType<typeof createEvents>,
) {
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
      inputSchema: z.object({ id: Workstream, title: z.string().max(120) }),
    },
    async (input, ctx) => {
      const session = ctx.mcpReq._meta?.[SESSION_META]
      const created = hub.create(input, typeof session === "string" ? session : null)
      return text({ ...created, url: options.pageUrl(created.id) })
    },
  )
  server.registerTool(
    "list_workstreams",
    { description: "List workstreams.", inputSchema: z.object({}) },
    async () => text(hub.list()),
  )
  server.registerTool(
    "get_page",
    {
      description: "Read a workstream's blocks (ids, kinds, MDX) and state.",
      inputSchema: z.object({ workstream: Workstream }),
    },
    async ({ workstream }) => text(pages.getPage(workstream)),
  )
  server.registerTool(
    "put_blocks",
    {
      description:
        "Create or replace blocks by id, in order. A block is GitHub-flavoured Markdown plus the hub's components (Ask, Asks, ActionRequired, Steps, Decision, Status, Notification, svg and mermaid fences). Empty mdx removes a block. All or nothing. With reset: true the page becomes exactly these blocks. Pictures and <Html> are not supported here yet, and questions cannot be answered on the page yet.",
      inputSchema: z.object({
        workstream: Workstream,
        blocks: z.array(z.object({ id: z.string(), mdx: z.string() })).max(100),
        reset: z.boolean().optional(),
      }),
    },
    async ({ workstream, blocks, reset }) => {
      const written = pages.putBlocks(workstream, blocks, reset)
      return text({ blocks: written, url: options.pageUrl(workstream) })
    },
  )
  server.registerTool(
    "get_responses",
    {
      description: "Read the user's answers on a workstream, oldest first.",
      inputSchema: z.object({ workstream: Workstream }),
    },
    async ({ workstream }) => {
      const responses = hub.responses(workstream)
      await options.wrote()
      return text(responses)
    },
  )
  return server
}
