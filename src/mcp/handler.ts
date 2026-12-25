// The /mcp endpoint. createMcpHandler builds a fresh McpServer per request (stateless) and serves
// both protocol eras: 2026-07-28 for clients that ask for it (Claude Code only loads MCP skills on
// it) and the 2025 stateless fallback for the rest. The skills catalog is built once and shared.
import { toNodeHandler } from "@modelcontextprotocol/node"
import { createMcpHandler } from "@modelcontextprotocol/server"
import type { EventsExtension } from "@modelcontextprotocol/server/ext/events"
import { createMcpServer, type ToolCall } from "@threadwrangler/mcp"
import type { Hub } from "../hub/hub.ts"
import { registerFileTool } from "./file-tool.ts"
import { readAsset, readCardView } from "./files.ts"
import { hubSkills, skillTexts } from "./skills.ts"

export function mcpHandler(
  hub: Hub,
  publicUrl: string,
  events?: EventsExtension,
  log?: (call: ToolCall) => void,
) {
  const skills = hubSkills()
  const prompts = skillTexts()
  return toNodeHandler(
    createMcpHandler(
      async () =>
        createMcpServer(hub, {
          files: {
            register: (server, lease) => registerFileTool(server, hub, lease),
            unattached: (thread, blocks) => hub.unattached(thread, blocks),
          },
          skills: await skills,
          events,
          log,
          prompts,
          card: readCardView,
          readAsset,
          pageUrl: (id) => `${publicUrl}/thread/${encodeURIComponent(id)}`,
          panelUrl: (session) => `${publicUrl}/panel?to=${encodeURIComponent(session)}`,
        }),
      { onerror: (error) => hub.note({ event: "error", where: "mcp" }, error) },
    ),
  )
}
