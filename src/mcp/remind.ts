// Adds the hub's upkeep reminder to tool replies, as a content item of its own so a JSON reply
// stays parseable. Call before the tools are registered.
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "../hub/hub.ts"

type Result = { content: { type: "text"; text: string }[]; isError?: boolean }
type Handler = (args: unknown, ctx: unknown) => Promise<Result>

export function remindOnReplies(
  server: McpServer,
  hub: Hub,
  sessionOf: (ctx: never) => string | null,
) {
  const register = server.registerTool.bind(server) as unknown as (
    name: string,
    config: unknown,
    handler: Handler,
  ) => unknown
  const wrapped = (name: string, config: unknown, handler: Handler) =>
    register(name, config, async (args, ctx) => {
      const result = await handler(args, ctx)
      const session = sessionOf(ctx as never)
      // The chat card calls respond_from_card itself; no agent reads that reply.
      if (!session || result.isError || name === "respond_from_card") return result
      const text = hub.upkeepReminder(session)
      if (!text) return result
      return { ...result, content: [...result.content, { type: "text" as const, text }] }
    })
  server.registerTool = wrapped as unknown as McpServer["registerTool"]
}
