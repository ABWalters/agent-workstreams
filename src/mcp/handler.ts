// The /mcp endpoint. createMcpHandler builds a fresh McpServer per request (stateless) and serves
// both protocol eras: 2026-07-28 for clients that ask for it (Claude Code only loads MCP skills on
// it) and the 2025 stateless fallback for the rest. The skills catalog is built once and shared.
import { toNodeHandler } from "@modelcontextprotocol/node"
import { createMcpHandler } from "@modelcontextprotocol/server"
import type { EventsExtension } from "@modelcontextprotocol/server/ext/events"
import type { Hub } from "../hub/hub.ts"
import { createMcpServer } from "./server.ts"
import { hubSkills } from "./skills.ts"

export function mcpHandler(hub: Hub, publicUrl: string, events?: EventsExtension) {
  const skills = hubSkills()
  return toNodeHandler(
    createMcpHandler(async () =>
      createMcpServer(hub, {
        skills: await skills,
        events,
        pageUrl: (id) => `${publicUrl}/w/${encodeURIComponent(id)}`,
        panelUrl: (session) => `${publicUrl}/panel?to=${encodeURIComponent(session)}`,
      }),
    ),
  )
}
