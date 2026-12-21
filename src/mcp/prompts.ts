// The hub's skills as MCP prompts: for a client that lists prompts but not the Skills extension.
// Each prompt returns the SKILL.md body, so the text exists once (skills/<name>/SKILL.md).
import type { McpServer } from "@modelcontextprotocol/server"
import { readSkill, SKILL_NAMES } from "./skills.ts"

export function registerHubPrompts(server: McpServer): void {
  for (const name of SKILL_NAMES) {
    const skill = readSkill(name)
    server.registerPrompt(name, { description: skill.description }, async () => ({
      messages: [{ role: "user", content: { type: "text", text: skill.body } }],
    }))
  }
}
