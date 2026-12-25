// The MCP surface. Each HTTP request gets a fresh McpServer (stateless Streamable HTTP), so every
// session shares the hub's files rather than a per-connection state. Tools are thin: they call the
// hub and shape the reply. The owning OpenCode session arrives in request metadata, not an argument.
// The rules and examples for agents live in help.ts; the tool descriptions point there.
import { McpServer } from "@modelcontextprotocol/server"
import type { EventsExtension } from "@modelcontextprotocol/server/ext/events"
import type { SkillsExtension } from "@modelcontextprotocol/server/ext/skills"
import { STATES } from "@threadwrangler/contract"
import type { Hub } from "@threadwrangler/rules"
import { agentResponse, HubError, LIMITS } from "@threadwrangler/rules"
import { z } from "zod"
import { registerAssetTool } from "./asset-tool.ts"
import {
  CARD_MIME,
  CARD_UI,
  CARD_URI,
  cardResult,
  finishedCard,
  textResult,
  watchNeeds,
} from "./card.ts"
import { registerCleanupTools } from "./cleanup-tools.ts"
import { findTopic, renderTopic, topicFor, topicNames } from "./help.ts"
import { listenHint } from "./listen.ts"
import { registerPanelTool } from "./panel-tool.ts"
import { registerHubPrompts } from "./prompts.ts"
import { remindOnReplies } from "./remind.ts"
import type { SkillText } from "./skill-text.ts"
import { logCalls, type ToolCall } from "./tool-log.ts"

export const SESSION_META = "ai.opencode/sessionID"

export type McpOptions = {
  // The hub's skills, served through the MCP Skills extension. Without it only prompts carry them.
  skills?: SkillsExtension
  // The page address for a thread, as people open it. Tool results carry it.
  pageUrl?: (thread: string) => string
  // The side panel's address for one session.
  panelUrl?: (session: string) => string
  // The `answers` event layer, shared by every server this process makes (see events.ts).
  events?: EventsExtension
  // Keeps a record of each tool call, without page contents or user text (see tool-log.ts).
  log?: (call: ToolCall) => void
  // The hub's skills, as prompts.
  prompts: SkillText[]
  // The chat card view (see cardView).
  card: () => string
  readAsset: (ref: string) => Uint8Array | undefined
  // Only a hub that can read the session's disk takes files.
  files?: {
    register(server: McpServer, lease: Lease): void
    // Warnings for paths the blocks write that are not attached.
    unattached(thread: string, blocks: string[]): Promise<string[]>
  }
}

export type Lease = (ctx: { mcpReq: { _meta?: Record<string, unknown> } }, thread: string) => void

const Id = z.string().describe("Thread id, for example billing-service.")
const Block = z.string().describe("Stable block id, for example progress or decision-c1.")
const After = z.string().nullable().optional()

const State = z.enum(STATES.filter((s) => s !== "finished") as [string, ...string[]])

// The one line about routing, shared by the server instructions and the tools that read responses.
const ROUTING =
  "Answers go to one subscriber: the session working on the thread (it called the hub in the last 15 min) if it subscribed, else the owner, else any subscriber. With none they wait on the page."

const PEEK =
  "With peek: true the call only reads: it does not renew your lease, so it does not take answers from the agent working on the thread. Use it to look at a thread you do not own."
const Peek = z.boolean().optional().describe("Read without renewing the lease.")

const PANEL_HINT = "Asked to show them beside the chat: open panel_url in the side panel."

export const INSTRUCTIONS = `Threadwrangler: pages where the user follows your work and answers your questions. Never leave a question, decision or request only in chat: put it on a thread.

One thread per goal, titled for it. New goal: new thread linking the old. Goal reached: finish it.

Answers arrive as an "answers" event: subscribe when you open a thread (help topic "listening"), read with get_responses. Images: get_asset. Nudges: help "nudges".

Write GFM for a new reader, linking references: help "markdown". Be brief: help "limits".

Skills: "threads" (skill://threads/SKILL.md) and "thread-cleanup" (skill://thread-cleanup/SKILL.md); without MCP skills, use the prompts of the same names. Syntax and MDX rules: help.

${ROUTING}`

export function createMcpServer(hub: Hub, options: McpOptions): McpServer {
  const pageUrl = options.pageUrl ?? ((id: string) => `/thread/${encodeURIComponent(id)}`)
  const server = new McpServer(
    { name: "threadwrangler", version: "0.1.0" },
    {
      // Only a hub with a side panel tells agents about it.
      instructions: options.panelUrl ? `${INSTRUCTIONS}\n\n${PANEL_HINT}` : INSTRUCTIONS,
      extensions: [options.skills, options.events].filter((e) => e !== undefined),
    },
  )
  registerHubPrompts(server, options.prompts)
  remindOnReplies(server, hub, sessionOf)
  if (options.log) logCalls(server, options.log, sessionOf)

  // Every call that names a thread renews the calling session's lease on it. A call with no
  // session (no OpenCode metadata) or an unknown thread renews nothing; the handler reports
  // its own error.
  const lease = (ctx: Ctx, thread: string | undefined) => {
    const session = sessionOf(ctx)
    if (!session || !thread) return
    try {
      hub.renewLease(thread, session)
    } catch {
      // Unknown thread: the handler that follows says so.
    }
  }

  // A write's reply, followed by the question about blocks nobody has touched for a while.
  const hint = (thread: string) => {
    const text = hub.outdatedHint(thread)
    return text ? `\n${text}` : ""
  }

  // Only the page writes (put_block, put_blocks) carry the title check: see title-hint.ts.
  const titleCheck = (thread: string) => {
    const text = hub.titleHint(thread)
    return text ? `\n${text}` : ""
  }

  server.registerResource(
    "threadwrangler-card",
    CARD_URI,
    {
      mimeType: CARD_MIME,
      description: "Threadwrangler chat card",
      _meta: { ui: { prefersBorder: false } },
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: CARD_MIME, text: options.card() }],
    }),
  )

  server.registerTool(
    "help",
    {
      description: `How to use Threadwrangler: the workflow, MDX blocks, asking the user, responses, images and diagrams, each with copyable examples. Call with a topic, or none to list them. Topics: ${topicNames()}.`,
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
  options.files?.register(server, lease)
  const loose = async (thread: string, blocks: string[]) =>
    (await options.files?.unattached(thread, blocks)) ?? []
  if (options.panelUrl) registerPanelTool(server, hub, options.panelUrl)

  server.registerTool(
    "create_thread",
    {
      description:
        'Create a thread owned by this session. Use a short title. Returns the page URL to give the user, and how to subscribe to the "answers" event that tells you when the user has answered.',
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
            'The request id from a "Please start a thread" message. Links the new thread to the user\'s message on Home.',
          ),
      }),
    },
    async (args, ctx) => {
      const owners = await hub.ownerFor(sessionOf(ctx))
      const thread = checked(() => hub.create({ ...args, ...owners }))
      lease(ctx, thread.id)
      const listen = listenHint(thread.id, sessionOf(ctx))
      return textResult(JSON.stringify({ ...thread, page: pageUrl(thread.id), listen }, null, 2))
    },
  )

  server.registerTool(
    "get_page",
    {
      description: `Read a thread's blocks (ids, kinds, MDX) and state, so you can see what is there before editing. ${ROUTING} ${PEEK}`,
      inputSchema: z.object({ thread: Id, peek: Peek }),
    },
    async ({ thread, peek }, ctx) => {
      if (!peek) lease(ctx, thread)
      return textResult(JSON.stringify(hub.getPage(thread), null, 2))
    },
  )

  server.registerTool(
    "put_block",
    {
      description:
        'Create or replace one block by id. MDX: GitHub-flavoured Markdown (help topic "markdown") plus Notification, Ask, Asks, ActionRequired, Message (an email or chat message to approve: help topic "messages"), Steps, Decision, Decisions, WorkInProgress, Status, Image, Html, and gherkin (requirements), timeline, svg and mermaid fences (help topics of those names); no import, export or {expressions}. Call help with topic "blocks" for the rules, "asking" for questions, "images", "svg" and "diagrams" for pictures and diagrams. Questions are answered on the page, never in chat.',
      inputSchema: z.object({ thread: Id, id: Block, mdx: z.string(), after: After }),
      _meta: CARD_UI,
    },
    async ({ thread, id, mdx, after }, ctx) => {
      lease(ctx, thread)
      const link = pageUrl(thread)
      const { saved: block, card } = watchNeeds(hub, thread, link, () =>
        checked(() => hub.putBlock(thread, id, mdx, after)),
      )
      const { kind, interactive, warnings } = block
      const saved = interactive
        ? `Block ${id} (${kind}) saved in ${thread}. Give the user this page to answer: ${link}`
        : `Block ${id} (${kind}) saved in ${thread}.`
      const unread = await loose(thread, [mdx])
      return cardResult(
        card,
        saved + warningText([...warnings, ...unread]) + hint(thread) + titleCheck(thread),
      )
    },
  )

  server.registerTool(
    "put_blocks",
    {
      description:
        'Create or replace several blocks at once, in order, with the same MDX rules as put_block (call help with topic "blocks"). All or nothing: one bad block rejects the whole call. With reset: true, the page is first archived (its blocks and comments move to Earlier version) and then becomes exactly these blocks. Prefer reset when most of the page is stale.',
      inputSchema: z.object({
        thread: Id,
        blocks: z
          .array(z.object({ id: Block, mdx: z.string() }))
          .describe("The blocks, in page order."),
        reset: z
          .boolean()
          .optional()
          .describe("Archive every current block first, so the page becomes exactly these."),
      }),
      _meta: CARD_UI,
    },
    async ({ thread, blocks, reset }, ctx) => {
      lease(ctx, thread)
      const link = pageUrl(thread)
      const { saved, card } = watchNeeds(hub, thread, link, () =>
        checked(() => hub.putBlocks(thread, blocks, reset === true)),
      )
      const ids = saved.map((b) => b.id).join(", ")
      const archived = reset ? " The previous blocks are in Earlier version." : ""
      const warnings = saved.flatMap((b) => b.warnings)
      const paths = blocks.map((b) => b.mdx)
      const all = [...warnings, ...(await loose(thread, paths))]
      return cardResult(
        card,
        `Saved ${saved.length} blocks in ${thread}: ${ids}.${archived} Page: ${link}${warningText(all)}${hint(thread)}${titleCheck(thread)}`,
      )
    },
  )

  server.registerTool(
    "remove_block",
    {
      description:
        "Remove one block from a thread's page. It is archived with its comments (Earlier version), not deleted. Remove a block once it no longer applies rather than leaving a 'Done' or 'Superseded' stub.",
      inputSchema: z.object({ thread: Id, id: Block }),
    },
    async ({ thread, id }, ctx) => {
      lease(ctx, thread)
      hub.removeBlock(thread, id)
      return textResult(`Block ${id} removed from ${thread}.${hint(thread)}`)
    },
  )

  server.registerTool(
    "reply_to_comment",
    {
      description:
        "Answer the user inside one comment, where they will read it under the block. `comment` is the id of the comment's first message: the `id` of the comment in get_responses, or its `replyTo` when that is set. Then resolve_comments once it is addressed.",
      inputSchema: z.object({
        thread: Id,
        comment: z.string().describe("The id of the comment's first message."),
        text: z.string().describe("Plain text, up to 2000 characters."),
      }),
    },
    async ({ thread, comment, text }, ctx) => {
      lease(ctx, thread)
      hub.replyToComment(thread, comment, text)
      return textResult(`Replied in ${comment} in ${thread}.${hint(thread)}`)
    },
  )

  server.registerTool(
    "resolve_comments",
    {
      description:
        "Resolve the comments you have addressed: on one block, or on the whole page when block is omitted. Call it after you have replaced or removed the block the comment was about.",
      inputSchema: z.object({
        thread: Id,
        block: Block.optional().describe("Only this block's comments; omit for the whole page."),
        file: z.string().optional().describe("Only the comments on this attached file's path."),
      }),
    },
    async ({ thread, block, file }, ctx) => {
      lease(ctx, thread)
      hub.resolveComments(thread, block, file)
      return textResult(
        `Resolved comments on ${file ?? block ?? "every block"} in ${thread}.${hint(thread)}`,
      )
    },
  )

  server.registerTool(
    "move_block",
    {
      description: "Move a block to sit after another block, or to the top when after is null.",
      inputSchema: z.object({ thread: Id, id: Block, after: z.string().nullable() }),
    },
    async ({ thread, id, after }, ctx) => {
      lease(ctx, thread)
      hub.moveBlock(thread, id, after)
      return textResult(`Block ${id} moved in ${thread}.${hint(thread)}`)
    },
  )

  server.registerTool(
    "notify",
    {
      description: "Append a short progress note to a thread. Shows on the page, not in chat.",
      inputSchema: z.object({
        thread: Id,
        text: z.string().describe(`One short note, at most ${LIMITS.notification} characters.`),
      }),
    },
    async ({ thread, text }, ctx) => {
      lease(ctx, thread)
      const notification = checked(() => hub.notify(thread, text))
      return textResult(`Note on ${thread}: ${notification.text}${hint(thread)}`)
    },
  )

  server.registerTool(
    "set_state",
    {
      description:
        "Set a thread to active, waiting (needs the user), or blocked. Use finish_thread to finish. A send from the user puts the thread with you until you write to it; open questions then show as waiting on them again.",
      inputSchema: z.object({
        thread: Id,
        state: State,
        summary: z
          .string()
          .optional()
          .describe(`Replace the one-line summary, at most ${LIMITS.summary} characters.`),
      }),
    },
    async ({ thread, state, summary }, ctx) => {
      lease(ctx, thread)
      const updated = checked(() =>
        hub.setState(thread, state as "active" | "waiting" | "blocked", summary),
      )
      return textResult(`${updated.id} is now ${updated.state}.${hint(thread)}`)
    },
  )

  server.registerTool(
    "finish_thread",
    {
      description: "Mark a thread finished. No page content needs writing for it.",
      inputSchema: z.object({ thread: Id, summary: z.string().optional() }),
      _meta: CARD_UI,
    },
    async ({ thread, summary }, ctx) => {
      lease(ctx, thread)
      const finished = checked(() => hub.finish(thread, summary))
      const card = finishedCard(finished, pageUrl(thread))
      return cardResult(card, `${finished.title} finished.`)
    },
  )

  server.registerTool(
    "get_responses",
    {
      description: `Read the user's answers, done clicks, message approvals and comments, oldest first. Pass since = the last cursor to get only new ones; call help with topic "responses" for the fields. ${ROUTING} ${PEEK}`,
      inputSchema: z.object({
        thread: z.string().optional().describe("Limit to one thread."),
        since: z.string().optional().describe("Cursor from a previous call."),
        peek: Peek,
      }),
    },
    async ({ thread, since, peek }, ctx) => {
      if (!peek) lease(ctx, thread)
      const read = hub.responses({ thread, since, pickup: !peek })
      const responses = read.responses.map(agentResponse)
      return textResult(JSON.stringify({ ...read, responses }, null, 2))
    },
  )

  registerAssetTool(server, hub, lease, options.readAsset)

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
