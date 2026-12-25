// The tools the cleanup skill uses: list with ages, rename, archive, unarchive and delete. None of
// them renews a lease: a cleanup session must not take answers from the agent working on a stream.
// Archive is reversible; delete is permanent and guarded twice (see Hub.deleteThread).
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "@threadwrangler/rules"
import { LIST_STATES } from "@threadwrangler/rules"
import { z } from "zod"
import { textResult } from "./card.ts"

const Id = z.string().describe("Thread id, for example billing-service.")

export function registerCleanupTools(server: McpServer, hub: Hub): void {
  server.registerTool(
    "list_threads",
    {
      description:
        'List threads (not archived ones, unless state is "archived") with what cleanup needs: ageDays, waitingOnUser, waitingSince and waitingDays, lastUserActivityAt, openComments, needsYou, owner, holder and leaseActive (an agent called the server about it within the lease). Filter with state, olderThanDays or waitingOnUser. Call the thread-cleanup skill for how to use it.',
      inputSchema: z.object({
        state: z
          .enum(LIST_STATES)
          .optional()
          .describe("Only this state; archived lists the shelved."),
        olderThanDays: z
          .number()
          .min(0)
          .optional()
          .describe("Only those unchanged this many days."),
        waitingOnUser: z.boolean().optional().describe("Only those that are, or are not, waiting."),
      }),
    },
    async (filter) => textResult(JSON.stringify(hub.inventory(filter), null, 2)),
  )

  server.registerTool(
    "rename_thread",
    {
      description:
        "Change a thread's title and/or one-line summary, for a duplicate or a vague title. Does not count as a page write: its age and answer routing are unchanged.",
      inputSchema: z.object({
        thread: Id,
        title: z.string().optional().describe("New title, 1 to 120 characters."),
        summary: z.string().optional().describe("New one-line summary."),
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
      description:
        "Shelve a thread: hidden from Home and from list_threads, everything kept. Reversible with unarchive_thread. Refuses while a session is working on it unless force is true. Ask the user first; the thread-cleanup skill says when.",
      inputSchema: z.object({
        thread: Id,
        reason: z.string().describe("One line: why it is archived."),
        force: z.boolean().optional().describe("Archive even though a lease is live."),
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
      description: "Bring an archived thread back to Home.",
      inputSchema: z.object({ thread: Id }),
    },
    async ({ thread }) => {
      const updated = hub.unarchiveThread(thread)
      return textResult(`${updated.id} is back on Home.`)
    },
  )

  server.registerTool(
    "delete_thread",
    {
      description:
        "PERMANENTLY delete an archived thread with its blocks, answers and images. It cannot be undone. Only for a thread the user told you to delete, after it is archived. confirm must repeat the thread id.",
      inputSchema: z.object({
        thread: Id,
        confirm: z.string().describe("The thread id again, to confirm."),
      }),
    },
    async ({ thread, confirm }) => {
      hub.deleteThread(thread, confirm)
      return textResult(`${thread} deleted for good.`)
    },
  )
}
