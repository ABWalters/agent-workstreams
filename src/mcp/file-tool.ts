// attach_file: puts a file of the owning session's repo on a thread, to read and comment on.
import type { McpServer } from "@modelcontextprotocol/server"
import { FILE_KINDS } from "@threadwrangler/contract"
import { type Lease, textResult } from "@threadwrangler/mcp"
import { z } from "zod"
import type { Hub } from "../hub/hub.ts"

export function registerFileTool(server: McpServer, hub: Hub, lease: Lease) {
  server.registerTool(
    "attach_file",
    {
      description:
        'Attach a file from your repo to a thread (a plan, decision or finding), so the user can read it on the page and comment on Markdown. Write its path in a block to show it there. Later edits show by themselves. Call help with topic "files".',
      inputSchema: z.object({
        thread: z.string().describe("Thread id."),
        path: z
          .string()
          .describe("Relative to the repo root, or absolute for a file in a worktree of it."),
        kind: z.enum(FILE_KINDS).optional().describe("Default other."),
        remove: z.boolean().optional().describe("Only to take a file off the list."),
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
