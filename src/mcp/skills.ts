// The hub's skills: plain SKILL.md files in the repo's skills/ folder, the one copy of the text.
// They reach agents three ways: the MCP Skills extension (SEP-2640, `skill://<name>/SKILL.md`),
// MCP prompts for clients that have prompts but no skills, and as ordinary skill folders.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import type { SkillCatalog } from "@modelcontextprotocol/server/ext/skills"
import { loadSkills } from "@modelcontextprotocol/server/ext/skills/node"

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

export type Skill = { name: string; description: string; body: string }

// One skill's frontmatter fields and its body, read from the file.
export function readSkill(name: string): Skill {
  const text = readFileSync(join(SKILLS_DIR, name, "SKILL.md"), "utf8")
  const match = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(text)
  if (!match) throw new Error(`skills/${name}/SKILL.md has no frontmatter`)
  const description =
    /^description:\s*(.+)$/m
      .exec(match[1] ?? "")?.[1]
      ?.trim()
      .replace(/^"(.*)"$/, "$1") ?? ""
  return { name, description, body: match[2] ?? "" }
}
