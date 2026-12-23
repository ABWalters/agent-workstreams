// panel_url: the address of the side panel for the calling session.
import type { McpServer } from "@modelcontextprotocol/server"
import { z } from "zod"
import type { Hub } from "../hub/hub.ts"
import { textResult } from "./card.ts"
import { sessionOf } from "./server.ts"

export function registerPanelTool(
  server: McpServer,
  hub: Hub,
  panelUrl = (session: string) => `/panel?to=${encodeURIComponent(session)}`,
) {
  server.registerTool(
    "panel_url",
    {
      description:
        "The address of this session's side panel: its workstreams, answering, and starting a new one, in a narrow page. When the user asks to see them beside the chat, open this address in the host's side panel or built-in browser.",
      inputSchema: z.object({}),
    },
    async (_args, ctx) => {
      // Also records the session, so the panel knows it before its first workstream.
      const { owner } = await hub.ownerFor(sessionOf(ctx))
      if (!owner) {
        const why = "This client sends no session id, so there is no panel for this session."
        return { ...textResult(why), isError: true }
      }
      return textResult(`Open this in the side panel: ${panelUrl(owner)}`)
    },
  )
}
