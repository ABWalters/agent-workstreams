// One record per MCP tool call, for debugging what an agent did. It holds no page contents and no
// user text: reads keep only sizes, writes and errors keep a first line with the arguments'
// words taken out. Call after remindOnReplies and before the tools are registered.
import type { McpServer } from "@modelcontextprotocol/server"

export type ToolCall = {
  at: string
  session: string | null
  tool: string
  thread: string | null
  argBytes: number
  resultBytes: number
  ok: boolean
  text?: string
}

type Result = { content: { type: string; text?: string }[]; isError?: boolean }
type Handler = (args: unknown, ctx: unknown) => Promise<Result>

// Tools whose success line is a confirmation. notify and finish_thread are left out: their replies
// repeat the note or the title.
const WRITES = new Set([
  "put_block",
  "put_blocks",
  "remove_block",
  "move_block",
  "reply_to_comment",
  "resolve_comments",
  "set_state",
])
// Arguments that name things rather than carry words.
const NAMES = new Set(["thread", "id", "block", "after", "comment", "state", "since"])
const MAX_TEXT = 200

export function logCalls(
  server: McpServer,
  log: (call: ToolCall) => void,
  sessionOf: (ctx: never) => string | null,
) {
  const register = server.registerTool.bind(server) as unknown as (
    name: string,
    config: unknown,
    handler: Handler,
  ) => unknown
  const wrapped = (tool: string, config: unknown, handler: Handler) =>
    register(tool, config, async (args, ctx) => {
      const record = (ok: boolean, reply: string) => {
        const named = (args ?? {}) as { thread?: unknown }
        const text = ok && !WRITES.has(tool) ? "" : safeLine(reply, args)
        log({
          at: new Date().toISOString(),
          session: sessionOf(ctx as never),
          tool,
          thread:
            typeof named.thread === "string"
              ? named.thread.slice(0, MAX_TEXT)
              : tool === "create_thread" && ok
                ? createdId(reply)
                : null,
          argBytes: bytes(JSON.stringify(args ?? {})),
          resultBytes: bytes(reply),
          ok,
          ...(text ? { text } : {}),
        })
      }
      try {
        const result = await handler(args, ctx)
        record(!result.isError, result.content[0]?.text ?? "")
        return result
      } catch (error) {
        record(false, (error as Error).message)
        throw error
      }
    })
  server.registerTool = wrapped as unknown as McpServer["registerTool"]
}

// The first line, with whatever the caller wrote removed: the arguments' lines, and anything
// quoted that is not one of the names they gave.
export function safeLine(reply: string, args: unknown): string {
  const names = new Set<string>()
  const words: string[] = []
  const walk = (value: unknown, key: string) => {
    if (typeof value === "string") {
      if (NAMES.has(key)) names.add(value)
      else words.push(...value.split("\n").map((l) => l.trim()))
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, Array.isArray(value) ? key : k)
    }
  }
  walk(args, "")
  let line = reply
  for (const word of words.filter((w) => w.length > 2).sort((a, b) => b.length - a.length)) {
    line = line.replaceAll(word, "…")
  }
  line = (line.split("\n")[0] ?? "").replace(/(["`])(.*?)\1/g, (all, _q, inner) =>
    names.has(inner) ? all : "…",
  )
  return line.slice(0, MAX_TEXT)
}

function createdId(reply: string): string | null {
  try {
    return (JSON.parse(reply) as { id?: string }).id ?? null
  } catch {
    return null
  }
}

const bytes = (text: string) => new TextEncoder().encode(text).length
