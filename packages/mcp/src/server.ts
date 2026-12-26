// The MCP surface. Each HTTP request gets a fresh McpServer (stateless Streamable HTTP), so every
// session shares the hub's files rather than a per-connection state. Tools are thin: they call the
// hub and shape the reply. The owning OpenCode session arrives in request metadata, not an argument.
// The words an agent reads (instructions, descriptions, help) live in packages/guidance; see guidance.ts.
import { McpServer } from "@modelcontextprotocol/server"
import type { EventsExtension } from "@modelcontextprotocol/server/ext/events"
import type { SkillsExtension } from "@modelcontextprotocol/server/ext/skills"
import { STATES, type Thread } from "@threadwrangler/contract"
import type { ToolName } from "@threadwrangler/guidance"
import type { Hub } from "@threadwrangler/rules"
import { agentResponse, HubError, numbered } from "@threadwrangler/rules"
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
import { INSTRUCTIONS, PANEL_HINT, toolText } from "./guidance.ts"
import { findTopics, overview, renderTopic, topicFor, topicNames } from "./help.ts"
import { listenHint } from "./listen.ts"
import { registerPanelTool } from "./panel-tool.ts"
import { registerHubPrompts } from "./prompts.ts"
import { remindOnReplies } from "./remind.ts"
import type { SkillText } from "./skill-text.ts"
import { logCalls, type ToolCall } from "./tool-log.ts"

export { INSTRUCTIONS }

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

// Parameter schemas. The descriptions come from each tool's file (see guidance.ts).
const param = (tool: ToolName, name: string) => toolText(tool).param(name)
const Id = (tool: ToolName) => z.string().describe(param(tool, "thread"))
const Goal = (tool: ToolName) => z.string().optional().describe(param(tool, "goal"))
const Milestones = (tool: ToolName) =>
  z.array(z.string()).optional().describe(param(tool, "milestones"))
const Numbers = (name: string) =>
  z.array(z.number().int()).optional().describe(param("notify", name))
// The list an agent counts from, after a write that shows or moves it.
const planText = (milestones: Thread["milestones"]) =>
  milestones ? `\nMilestones:\n${numbered(milestones)}` : ""
const Block = (tool: ToolName) => z.string().describe(param(tool, "id"))
const After = z.string().nullable().optional()
const Peek = (tool: ToolName) => z.boolean().optional().describe(param(tool, "peek"))

const State = z.enum(STATES.filter((s) => s !== "finished") as [string, ...string[]])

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
      description: toolText("help").description,
      inputSchema: z.object({
        topics: z.array(z.string()).optional().describe(param("help", "topics")),
      }),
    },
    async ({ topics }) => {
      if (!topics || topics.length === 0) return textResult(overview())
      const { found, missing } = findTopics(topics)
      if (missing.length > 0) {
        const names = missing.map((name) => `"${name}"`).join(", ")
        const error = `No topic ${names}. Topics: ${topicNames()}.`
        return { ...textResult(error), isError: true }
      }
      return textResult(found.map(renderTopic).join("\n\n---\n\n"))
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
      description: toolText("create_thread").description,
      inputSchema: z.object({
        title: z.string().describe(param("create_thread", "title")),
        id: z.string().optional().describe(param("create_thread", "id")),
        summary: z.string().optional().describe(param("create_thread", "summary")),
        request: z.string().optional().describe(param("create_thread", "request")),
        goal: Goal("create_thread"),
        milestones: Milestones("create_thread"),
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
      description: toolText("get_page").description,
      inputSchema: z.object({ thread: Id("get_page"), peek: Peek("get_page") }),
    },
    async ({ thread, peek }, ctx) => {
      if (!peek) lease(ctx, thread)
      return textResult(JSON.stringify(hub.getPage(thread), null, 2))
    },
  )

  server.registerTool(
    "put_block",
    {
      description: toolText("put_block").description,
      inputSchema: z.object({
        thread: Id("put_block"),
        id: Block("put_block"),
        mdx: z.string(),
        after: After,
      }),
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
      description: toolText("put_blocks").description,
      inputSchema: z.object({
        thread: Id("put_blocks"),
        blocks: z
          .array(
            z.object({
              id: z.string().describe(param("put_blocks", "blocks.id")),
              mdx: z.string(),
            }),
          )
          .describe(param("put_blocks", "blocks")),
        reset: z.boolean().optional().describe(param("put_blocks", "reset")),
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
      description: toolText("remove_block").description,
      inputSchema: z.object({ thread: Id("remove_block"), id: Block("remove_block") }),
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
      description: toolText("reply_to_comment").description,
      inputSchema: z.object({
        thread: Id("reply_to_comment"),
        comment: z.string().describe(param("reply_to_comment", "comment")),
        text: z.string().describe(param("reply_to_comment", "text")),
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
      description: toolText("resolve_comments").description,
      inputSchema: z.object({
        thread: Id("resolve_comments"),
        block: z.string().optional().describe(param("resolve_comments", "block")),
        file: z.string().optional().describe(param("resolve_comments", "file")),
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
      description: toolText("move_block").description,
      inputSchema: z.object({
        thread: Id("move_block"),
        id: Block("move_block"),
        after: z.string().nullable(),
      }),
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
      description: toolText("notify").description,
      inputSchema: z.object({
        thread: Id("notify"),
        text: z.string().describe(param("notify", "text")),
        done: Numbers("done"),
        now: Numbers("now"),
      }),
    },
    async ({ thread, text, done, now }, ctx) => {
      lease(ctx, thread)
      const notification = checked(() => hub.notify(thread, text, { done, now }))
      const moved = done?.length || now ? planText(hub.get(thread).milestones) : ""
      return textResult(`Note on ${thread}: ${notification.text}${moved}${hint(thread)}`)
    },
  )

  server.registerTool(
    "set_state",
    {
      description: toolText("set_state").description,
      inputSchema: z.object({
        thread: Id("set_state"),
        state: State,
        summary: z.string().optional().describe(param("set_state", "summary")),
        goal: Goal("set_state"),
        milestones: Milestones("set_state"),
      }),
    },
    async ({ thread, state, summary, goal, milestones }, ctx) => {
      lease(ctx, thread)
      const updated = checked(() =>
        hub.setState(thread, state as "active" | "waiting" | "blocked", summary, {
          goal,
          milestones,
        }),
      )
      const plan = milestones ? planText(updated.milestones) : ""
      return textResult(`${updated.id} is now ${updated.state}.${plan}${hint(thread)}`)
    },
  )

  server.registerTool(
    "finish_thread",
    {
      description: toolText("finish_thread").description,
      inputSchema: z.object({ thread: Id("finish_thread"), summary: z.string().optional() }),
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
      description: toolText("get_responses").description,
      inputSchema: z.object({
        thread: z.string().optional().describe(param("get_responses", "thread")),
        since: z.string().optional().describe(param("get_responses", "since")),
        peek: Peek("get_responses"),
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
      throw new Error(`${message}\nSee help for topic "${topicFor(message)}".`)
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
