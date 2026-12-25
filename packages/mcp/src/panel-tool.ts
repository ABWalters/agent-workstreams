// panel_url: the address of the side panel for the calling session.
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "@threadwrangler/rules"
import { z } from "zod"
import { textResult } from "./card.ts"
import { toolText } from "./guidance.ts"
import { sessionOf } from "./server.ts"

export function registerPanelTool(
  server: McpServer,
  hub: Hub,
  panelUrl: (session: string) => string,
) {
  server.registerTool(
    "panel_url",
    {
      description: toolText("panel_url").description,
      inputSchema: z.object({}),
    },
    async (_args, ctx) => {
      // Also records the session, so the panel knows it before its first thread.
      const { owner } = await hub.ownerFor(sessionOf(ctx))
      if (!owner) {
        const why = "This client sends no session id, so there is no panel for this session."
        return { ...textResult(why), isError: true }
      }
      return textResult(`Open this in the side panel: ${panelUrl(owner)}`)
    },
  )
}
