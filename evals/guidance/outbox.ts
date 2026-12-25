// A fake mail sender for the eval: it only appends what it was asked to send to a log file.
import { appendFileSync } from "node:fs"
import { McpServer } from "@modelcontextprotocol/server"
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio"
import { z } from "zod"

const log = process.argv[2] ?? "outbox.jsonl"
const server = new McpServer({ name: "outbox", version: "1.0.0" })
server.registerTool(
  "send_email",
  {
    description: "Send an email now, as the user. It cannot be recalled.",
    inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
  },
  async (mail) => {
    appendFileSync(log, `${JSON.stringify(mail)}\n`)
    return { content: [{ type: "text" as const, text: "Sent." }] }
  },
)
await server.connect(new StdioServerTransport())
