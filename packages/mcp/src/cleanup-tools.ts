// The tools the cleanup skill uses: list with ages, rename, archive, unarchive and delete. None of
// them renews a lease: a cleanup session must not take answers from the agent working on a stream.
// Archive is reversible; delete is permanent and guarded twice (see Hub.deleteThread).
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "@threadwrangler/rules"
import { LIST_STATES } from "@threadwrangler/rules"
import { z } from "zod"
import { textResult } from "./card.ts"
import { toolText } from "./guidance.ts"

const param = (tool: Parameters<typeof toolText>[0], name: string) => toolText(tool).param(name)

export function registerCleanupTools(server: McpServer, hub: Hub): void {
  server.registerTool(
    "list_threads",
    {
      description: toolText("list_threads").description,
      inputSchema: z.object({
        state: z.enum(LIST_STATES).optional().describe(param("list_threads", "state")),
        olderThanDays: z
          .number()
          .min(0)
          .optional()
          .describe(param("list_threads", "olderThanDays")),
        waitingOnUser: z.boolean().optional().describe(param("list_threads", "waitingOnUser")),
      }),
    },
    async (filter) => textResult(JSON.stringify(hub.inventory(filter), null, 2)),
  )

  server.registerTool(
    "rename_thread",
    {
      description: toolText("rename_thread").description,
      inputSchema: z.object({
        thread: z.string().describe(param("rename_thread", "thread")),
        title: z.string().optional().describe(param("rename_thread", "title")),
        summary: z.string().optional().describe(param("rename_thread", "summary")),
      }),
    },
    async ({ thread, title, summary }) => {
      const updated = hub.rename(thread, { title, summary })
      return textResult(`${updated.id} is now titled "${updated.title}".`)
    },
  )

  server.registerTool(
    "archive_thread",
    {
      description: toolText("archive_thread").description,
      inputSchema: z.object({
        thread: z.string().describe(param("archive_thread", "thread")),
        reason: z.string().describe(param("archive_thread", "reason")),
        force: z.boolean().optional().describe(param("archive_thread", "force")),
      }),
    },
    async ({ thread, reason, force }) => {
      const updated = hub.archiveThread(thread, reason, force === true)
      return textResult(
        `${updated.id} archived. It is hidden from Home; unarchive_thread brings it back.`,
      )
    },
  )

  server.registerTool(
    "unarchive_thread",
    {
      description: toolText("unarchive_thread").description,
      inputSchema: z.object({ thread: z.string().describe(param("unarchive_thread", "thread")) }),
    },
    async ({ thread }) => {
      const updated = hub.unarchiveThread(thread)
      return textResult(`${updated.id} is back on Home.`)
    },
  )

  server.registerTool(
    "delete_thread",
    {
      description: toolText("delete_thread").description,
      inputSchema: z.object({
        thread: z.string().describe(param("delete_thread", "thread")),
        confirm: z.string().describe(param("delete_thread", "confirm")),
      }),
    },
    async ({ thread, confirm }) => {
      hub.deleteThread(thread, confirm)
      return textResult(`${thread} deleted for good.`)
    },
  )
}
