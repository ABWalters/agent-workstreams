// The tools the cleanup skill uses: list with ages, rename, archive, unarchive and delete. None of
// them renews a lease: a cleanup session must not take answers from the agent working on a stream.
// Archive is reversible; delete is permanent and guarded twice (see Hub.deleteWorkstream).
import type { McpServer } from "@modelcontextprotocol/server"
import type { Hub } from "@status-hub/rules"
import { LIST_STATES } from "@status-hub/rules"
import { z } from "zod"
import { textResult } from "./card.ts"

const Id = z.string().describe("Workstream id, for example billing-service.")

export function registerCleanupTools(server: McpServer, hub: Hub): void {
  server.registerTool(
    "list_workstreams",
    {
      description:
        'List workstreams (not archived ones, unless state is "archived") with what cleanup needs: ageDays, waitingOnUser, waitingSince and waitingDays, lastUserActivityAt, openComments, needsYou, owner, holder and leaseActive (an agent called the hub about it within the lease). Filter with state, olderThanDays or waitingOnUser. Call the workstream-cleanup skill for how to use it.',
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
    "rename_workstream",
    {
      description:
        "Change a workstream's title and/or one-line summary, for a duplicate or a vague title. Does not count as a page write: its age and answer routing are unchanged.",
      inputSchema: z.object({
        workstream: Id,
        title: z.string().optional().describe("New title, 1 to 120 characters."),
        summary: z.string().optional().describe("New one-line summary."),
      }),
    },
    async ({ workstream, title, summary }) => {
      const updated = hub.rename(workstream, { title, summary })
      return textResult(`${updated.id} is now titled "${updated.title}".`)
    },
  )

  server.registerTool(
    "archive_workstream",
    {
      description:
        "Shelve a workstream: hidden from Home and from list_workstreams, everything kept. Reversible with unarchive_workstream. Refuses while a session is working on it unless force is true. Ask the user first; the workstream-cleanup skill says when.",
      inputSchema: z.object({
        workstream: Id,
        reason: z.string().describe("One line: why it is archived."),
        force: z.boolean().optional().describe("Archive even though a lease is live."),
      }),
    },
    async ({ workstream, reason, force }) => {
      const updated = hub.archiveWorkstream(workstream, reason, force === true)
      return textResult(
        `${updated.id} archived. It is hidden from Home; unarchive_workstream brings it back.`,
      )
    },
  )

  server.registerTool(
    "unarchive_workstream",
    {
      description: "Bring an archived workstream back to Home.",
      inputSchema: z.object({ workstream: Id }),
    },
    async ({ workstream }) => {
      const updated = hub.unarchiveWorkstream(workstream)
      return textResult(`${updated.id} is back on Home.`)
    },
  )

  server.registerTool(
    "delete_workstream",
    {
      description:
        "PERMANENTLY delete an archived workstream with its blocks, answers and images. It cannot be undone. Only for a workstream the user told you to delete, after it is archived. confirm must repeat the workstream id.",
      inputSchema: z.object({
        workstream: Id,
        confirm: z.string().describe("The workstream id again, to confirm."),
      }),
    },
    async ({ workstream, confirm }) => {
      hub.deleteWorkstream(workstream, confirm)
      return textResult(`${workstream} deleted for good.`)
    },
  )
}
