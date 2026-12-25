// The hub's skills as MCP prompts: for a client that lists prompts but not the Skills extension.
// Each prompt returns the SKILL.md body, so the text exists once (skills/<name>/SKILL.md).
import type { McpServer } from "@modelcontextprotocol/server"
import { parseSkill, type SkillText } from "./skill-text.ts"

export function registerHubPrompts(server: McpServer, skills: SkillText[]): void {
  for (const { name, text } of skills) {
    const skill = parseSkill(name, text)
    server.registerPrompt(name, { description: skill.description }, async () => ({
      messages: [{ role: "user", content: { type: "text", text: skill.body } }],
    }))
  }
}
