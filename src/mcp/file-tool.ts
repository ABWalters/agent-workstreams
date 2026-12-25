// attach_file: puts a file of the owning session's repo on a thread, to read and comment on.
import type { McpServer } from "@modelcontextprotocol/server"
import { FILE_KINDS } from "@threadwrangler/contract"
import { type Lease, textResult, toolText } from "@threadwrangler/mcp"
import { z } from "zod"
import type { Hub } from "../hub/hub.ts"

const param = (name: string) => toolText("attach_file").param(name)

export function registerFileTool(server: McpServer, hub: Hub, lease: Lease) {
  server.registerTool(
    "attach_file",
    {
      description: toolText("attach_file").description,
      inputSchema: z.object({
        thread: z.string().describe(param("thread")),
        path: z.string().describe(param("path")),
        kind: z.enum(FILE_KINDS).optional().describe(param("kind")),
        remove: z.boolean().optional().describe(param("remove")),
      }),
    },
    async ({ thread, path, kind, remove }, ctx) => {
      lease(ctx, thread)
      const file = await hub.attachFile(thread, { path, kind, remove })
      return textResult(
        file
          ? `Attached ${file.path} as "${file.title}". Later edits show by themselves.`
          : `Removed ${path} from ${thread}.`,
      )
    },
  )
}
