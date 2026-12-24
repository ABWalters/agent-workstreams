// The hub's skills: plain SKILL.md files in the repo's skills/ folder, the one copy of the text.
// They reach agents three ways: the MCP Skills extension (SEP-2640, `skill://<name>/SKILL.md`),
// MCP prompts for clients that have prompts but no skills, and as ordinary skill folders.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import type { SkillCatalog } from "@modelcontextprotocol/server/ext/skills"
import { loadSkills } from "@modelcontextprotocol/server/ext/skills/node"
import { parseSkill, type Skill } from "@threadwrangler/mcp"

export const SKILLS_DIR = join(import.meta.dir, "../../skills")

export const SKILL_NAMES = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort()

// Built once. The catalog holds metadata only; each request's server shares it, which is what
// the stateless per-request McpServer needs.
let catalog: Promise<SkillCatalog> | undefined
export function hubSkills(): Promise<SkillCatalog> {
  catalog ??= loadSkills(SKILLS_DIR)
  return catalog
}

export const skillTexts = () =>
  SKILL_NAMES.map((name) => ({
    name,
    text: readFileSync(join(SKILLS_DIR, name, "SKILL.md"), "utf8"),
  }))

export const readSkill = (name: string): Skill =>
  parseSkill(name, readFileSync(join(SKILLS_DIR, name, "SKILL.md"), "utf8"))
