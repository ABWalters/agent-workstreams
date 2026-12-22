// The MCP surface. Each HTTP request gets a fresh McpServer (stateless Streamable HTTP), so every
// session shares the hub's files rather than a per-connection state. Tools are thin: they call the
// hub and shape the reply. The owning OpenCode session arrives in request metadata, not an argument.
// The rules and examples for agents live in help.ts; the tool descriptions point there.
import { McpServer } from "@modelcontextprotocol/server"
import type { EventsExtension } from "@modelcontextprotocol/server/ext/events"
import type { SkillsExtension } from "@modelcontextprotocol/server/ext/skills"
import { type CardData, STATES } from "@status-hub/contract"
import { HubError } from "@status-hub/rules"
import { z } from "zod"
import type { Hub } from "../hub/hub.ts"
import { LIMITS } from "../mdx/limits.ts"
import { registerAssetTool } from "./asset-tool.ts"
import { readCardBundle } from "./bundle.ts"
import { CARD_MIME, CARD_URI, cardResult, textResult } from "./cards.ts"
import { registerCleanupTools } from "./cleanup-tools.ts"
import { findTopic, renderTopic, topicFor, topicNames } from "./help.ts"
import { listenHint } from "./listen.ts"
import { registerHubPrompts } from "./prompts.ts"
import { remindOnReplies } from "./remind.ts"

export const SESSION_META = "ai.opencode/sessionID"

export type McpOptions = {
  // The hub's skills, served through the MCP Skills extension. Without it only prompts carry them.
  skills?: SkillsExtension
  // The page address for a workstream, as people open it. Tool results carry it.
  pageUrl?: (workstream: string) => string
  // The `answers` event layer, shared by every server this process makes (see events.ts).
  events?: EventsExtension
}

const Id = z.string().describe("Workstream id, for example billing-service.")
const Block = z.string().describe("Stable block id, for example progress or decision-c1.")
const After = z.string().nullable().optional()

const State = z.enum(STATES.filter((s) => s !== "finished") as [string, ...string[]])

// The one line about routing, shared by the server instructions and the tools that read responses.
const ROUTING =
  "Answers go to one subscriber: the session working on the workstream (it called the hub in the last 15 min) if it subscribed, else the owner, else any subscriber. With none they wait on the page."

const PEEK =
  "With peek: true the call only reads: it does not renew your lease, so it does not take answers from the agent working on the workstream. Use it to look at a workstream you do not own."
const Peek = z.boolean().optional().describe("Read without renewing the lease.")

export const INSTRUCTIONS = `Workstreams: pages where the user follows your work and answers your questions. Never leave a question, decision or request only in chat: put it on a workstream first.

Answers arrive as an "answers" event: subscribe when you open a workstream (help topic "listening"), then read them with get_responses. Images in replies: get_asset. Nudges: help "nudges".

Write GitHub-flavoured Markdown, linking every reference, for a reader new to the work: help topic "markdown". Be brief, prune: topic "limits".

Skills: "workstreams" (skill://workstreams/SKILL.md) and "workstream-cleanup" (skill://workstream-cleanup/SKILL.md); without MCP skills, use the prompts of the same names. Syntax and MDX rules: help.

${ROUTING}`

export function createMcpServer(hub: Hub, options: McpOptions = {}): McpServer {
  const pageUrl = options.pageUrl ?? ((id: string) => `/w/${encodeURIComponent(id)}`)
  const server = new McpServer(
    { name: "status-hub", version: "0.1.0" },
    {
      instructions: INSTRUCTIONS,
      extensions: [options.skills, options.events].filter((e) => e !== undefined),
    },
  )
  registerHubPrompts(server)
  remindOnReplies(server, hub, sessionOf)

  // Every call that names a workstream renews the calling session's lease on it. A call with no
  // session (no OpenCode metadata) or an unknown workstream renews nothing; the handler reports
  // its own error.
  const lease = (ctx: Ctx, workstream: string | undefined) => {
    const session = sessionOf(ctx)
    if (!session || !workstream) return
    try {
      hub.renewLease(workstream, session)
    } catch {
      // Unknown workstream: the handler that follows says so.
    }
  }

  // A write's reply, followed by the question about blocks nobody has touched for a while.
  const hint = (workstream: string) => {
    const text = hub.outdatedHint(workstream)
    return text ? `\n${text}` : ""
  }

  server.registerResource(
    "status-hub-card",
    CARD_URI,
    {
      mimeType: CARD_MIME,
      description: "Workstreams chat card",
      _meta: { ui: { prefersBorder: true } },
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: CARD_MIME, text: readCardBundle() }],
    }),
  )

  server.registerTool(
    "help",
    {
      description: `How to use Workstreams: the workflow, MDX blocks, asking the user, responses, images and diagrams, each with copyable examples. Call with a topic, or none to list them. Topics: ${topicNames()}.`,
      inputSchema: z.object({
        topic: z.string().optional().describe("A topic name from the description."),
      }),
    },
    async ({ topic }) => {
      if (!topic) return textResult(`Topics: ${topicNames()}. Call help with one of them.`)
      const found = findTopic(topic)
      if (!found) {
        return { ...textResult(`No topic "${topic}". Topics: ${topicNames()}.`), isError: true }
      }
      return textResult(renderTopic(found))
    },
  )

  registerCleanupTools(server, hub)

  server.registerTool(
    "create_workstream",
    {
      description:
        'Create a workstream owned by this session. Use a short title. Returns the page URL to give the user, and how to subscribe to the "answers" event that tells you when the user has answered.',
      inputSchema: z.object({
        title: z
          .string()
          .describe(`Short human title, one line, at most ${LIMITS.title} characters.`),
        id: z.string().optional().describe("Optional slug; generated from the title when omitted."),
        summary: z
          .string()
          .optional()
          .describe(`One line shown on Home, at most ${LIMITS.summary} characters.`),
        request: z
          .string()
          .optional()
          .describe(
            'The request id from a "Please start a workstream" message. Links the new workstream to the user\'s message on Home.',
          ),
      }),
    },
    async (args, ctx) => {
      const owners = await hub.ownerFor(sessionOf(ctx))
      const workstream = checked(() => hub.create({ ...args, ...owners }))
      lease(ctx, workstream.id)
      const listen = listenHint(workstream.id, sessionOf(ctx))
      return textResult(
        JSON.stringify({ ...workstream, page: pageUrl(workstream.id), listen }, null, 2),
      )
    },
  )

  server.registerTool(
    "get_page",
    {
      description: `Read a workstream's blocks (ids, kinds, MDX) and state, so you can see what is there before editing. ${ROUTING} ${PEEK}`,
      inputSchema: z.object({ workstream: Id, peek: Peek }),
    },
    async ({ workstream, peek }, ctx) => {
      if (!peek) lease(ctx, workstream)
      return textResult(JSON.stringify(hub.getPage(workstream), null, 2))
    },
  )

  server.registerTool(
    "put_block",
    {
      description:
        'Create or replace one block by id. MDX: GitHub-flavoured Markdown (help topic "markdown") plus Notification, Ask, Asks, ActionRequired, Steps, Decision, Decisions, Status, Image, Html, and svg and mermaid fences; no import, export or {expressions}. Call help with topic "blocks" for the rules, "asking" for questions, "images", "svg" and "diagrams" for pictures and diagrams. Ask, Asks and ActionRequired return a chat card.',
      inputSchema: z.object({ workstream: Id, id: Block, mdx: z.string(), after: After }),
      _meta: { ui: { resourceUri: CARD_URI } },
    },
    async ({ workstream, id, mdx, after }, ctx) => {
      lease(ctx, workstream)
      const { kind, interactive, warnings } = checked(() =>
        hub.putBlock(workstream, id, mdx, after),
      )
      const link = pageUrl(workstream)
      const saved = interactive
        ? `Block ${id} (${kind}) saved in ${workstream}. Give the user this page to answer: ${link}`
        : `Block ${id} (${kind}) saved in ${workstream}.`
      const text = saved + warningText(warnings) + hint(workstream)
      if (!interactive) return textResult(text)
      const data: CardData = {
        view: "block",
        workstream: hub.get(workstream),
        block: hub.block(workstream, id),
        turn: hub.view(workstream).turn,
      }
      return cardResult(data, text)
    },
  )

  server.registerTool(
    "put_blocks",
    {
      description:
        'Create or replace several blocks at once, in order, with the same MDX rules as put_block (call help with topic "blocks"). All or nothing: one bad block rejects the whole call. With reset: true, the page is first archived (its blocks and comments move to Earlier version) and then becomes exactly these blocks. Prefer reset when most of the page is stale.',
      inputSchema: z.object({
        workstream: Id,
        blocks: z
          .array(z.object({ id: Block, mdx: z.string() }))
          .describe("The blocks, in page order."),
        reset: z
          .boolean()
          .optional()
          .describe("Archive every current block first, so the page becomes exactly these."),
      }),
    },
    async ({ workstream, blocks, reset }, ctx) => {
      lease(ctx, workstream)
      const saved = checked(() => hub.putBlocks(workstream, blocks, reset === true))
      const ids = saved.map((b) => b.id).join(", ")
      const archived = reset ? " The previous blocks are in Earlier version." : ""
      const warnings = saved.flatMap((b) => b.warnings)
      return textResult(
        `Saved ${saved.length} blocks in ${workstream}: ${ids}.${archived} Page: ${pageUrl(workstream)}${warningText(warnings)}${hint(workstream)}`,
      )
    },
  )

  server.registerTool(
    "remove_block",
    {
      description:
        "Remove one block from a workstream's page. It is archived with its comments (Earlier version), not deleted. Remove a block once it no longer applies rather than leaving a 'Done' or 'Superseded' stub.",
      inputSchema: z.object({ workstream: Id, id: Block }),
    },
    async ({ workstream, id }, ctx) => {
      lease(ctx, workstream)
      hub.removeBlock(workstream, id)
      return textResult(`Block ${id} removed from ${workstream}.${hint(workstream)}`)
    },
  )

  server.registerTool(
    "resolve_comments",
    {
      description:
        "Resolve the comment threads you have addressed: on one block, or on the whole page when block is omitted. Call it after you have replaced or removed the block the comment was about.",
      inputSchema: z.object({
        workstream: Id,
        block: Block.optional().describe("Only this block's threads; omit for the whole page."),
      }),
    },
    async ({ workstream, block }, ctx) => {
      lease(ctx, workstream)
      hub.resolveComments(workstream, block)
      return textResult(
        `Resolved comments on ${block ?? "every block"} in ${workstream}.${hint(workstream)}`,
      )
    },
  )

  server.registerTool(
    "move_block",
    {
      description: "Move a block to sit after another block, or to the top when after is null.",
      inputSchema: z.object({ workstream: Id, id: Block, after: z.string().nullable() }),
    },
    async ({ workstream, id, after }, ctx) => {
      lease(ctx, workstream)
      hub.moveBlock(workstream, id, after)
      return textResult(`Block ${id} moved in ${workstream}.${hint(workstream)}`)
    },
  )

  server.registerTool(
    "notify",
    {
      description: "Append a short progress note to a workstream. Shows as a chat card.",
      inputSchema: z.object({
        workstream: Id,
        text: z.string().describe(`One short note, at most ${LIMITS.notification} characters.`),
      }),
      _meta: { ui: { resourceUri: CARD_URI } },
    },
    async ({ workstream, text }, ctx) => {
      lease(ctx, workstream)
      const notification = checked(() => hub.notify(workstream, text))
      const data: CardData = { view: "notify", workstream: hub.get(workstream), notification }
      return cardResult(data, `Note on ${workstream}: ${notification.text}${hint(workstream)}`)
    },
  )

  server.registerTool(
    "set_state",
    {
      description:
        "Set a workstream to active, waiting (needs the user), or blocked. Use finish_workstream to finish. Sending puts the workstream with you until you post something that needs the user.",
      inputSchema: z.object({
        workstream: Id,
        state: State,
        summary: z
          .string()
          .optional()
          .describe(`Replace the one-line summary, at most ${LIMITS.summary} characters.`),
      }),
    },
    async ({ workstream, state, summary }, ctx) => {
      lease(ctx, workstream)
      const updated = checked(() =>
        hub.setState(workstream, state as "active" | "waiting" | "blocked", summary),
      )
      return textResult(`${updated.id} is now ${updated.state}.${hint(workstream)}`)
    },
  )

  server.registerTool(
    "finish_workstream",
    {
      description:
        "Mark a workstream finished. Renders the Finished card; no page content needs writing for it.",
      inputSchema: z.object({ workstream: Id, summary: z.string().optional() }),
      _meta: { ui: { resourceUri: CARD_URI } },
    },
    async ({ workstream, summary }, ctx) => {
      lease(ctx, workstream)
      const finished = checked(() => hub.finish(workstream, summary))
      return cardResult({ view: "finished", workstream: finished }, `${finished.title} finished.`)
    },
  )

  server.registerTool(
    "get_responses",
    {
      description: `Read the user's answers, done clicks and comments, oldest first. Pass since = the last cursor to get only new ones; call help with topic "responses" for the fields. ${ROUTING} ${PEEK}`,
      inputSchema: z.object({
        workstream: z.string().optional().describe("Limit to one workstream."),
        since: z.string().optional().describe("Cursor from a previous call."),
        peek: Peek,
      }),
    },
    async ({ workstream, since, peek }, ctx) => {
      if (!peek) lease(ctx, workstream)
      return textResult(
        JSON.stringify(hub.responses({ workstream, since, pickup: !peek }), null, 2),
      )
    },
  )

  server.registerTool(
    "respond_from_card",
    {
      description: "Answer from a chat card. Used by the card itself, not by the agent.",
      inputSchema: z.object({
        workstream: Id,
        block: Block,
        kind: z.enum(["answer", "done"]),
        question: z.string().optional(),
        choice: z.array(z.string()).optional(),
        skipped: z.boolean().optional(),
        text: z.string().optional(),
        fingerprint: z.string().optional().describe("The Ask version the card showed."),
      }),
      _meta: { ui: { visibility: ["app"] } },
    },
    async (input, ctx) => {
      const { workstream, block, kind, question, choice, skipped, text, fingerprint } = input
      lease(ctx, workstream)
      // The card answers one question at a time; it goes through the same batch path as the viewer.
      const item =
        kind === "done"
          ? { kind: "done" as const, block, fingerprint }
          : {
              kind: "answer" as const,
              block,
              question,
              choice: choice ?? [],
              skipped,
              text,
              fingerprint,
            }
      const batch = hub.submitBatch(workstream, [item])
      return textResult(`Recorded in batch ${batch.id}. The agent hears of it after a short hold.`)
    },
  )

  registerAssetTool(server, hub, lease)

  return server
}

// Runs a write. A value the hub rejects (an MDX rule, a length limit) gets the help topic that
// explains it, so the agent can read the rule and send again.
function checked<T>(write: () => T): T {
  try {
    return write()
  } catch (error) {
    if (error instanceof HubError && error.status === 400) {
      const message = error.message
      throw new Error(`${message}\nSee help with topic "${topicFor(message)}".`)
    }
    throw error
  }
}

// The soft warnings of a write, one per line, for the tool result. Empty when there are none.
function warningText(warnings: string[]): string {
  return warnings.map((w) => `\nWarning: ${w}`).join("")
}

// The calling request's context, as the SDK passes it to a tool handler.
type Ctx = { mcpReq: { _meta?: Record<string, unknown> } }

export function sessionOf(ctx: Ctx): string | null {
  const value = ctx.mcpReq._meta?.[SESSION_META]
  return typeof value === "string" && value.length > 0 ? value : null
}
