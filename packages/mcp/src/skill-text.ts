// One skill's frontmatter fields and its body, from its SKILL.md.
export type SkillText = { name: string; text: string }
export type Skill = { name: string; description: string; body: string }

export function parseSkill(name: string, text: string): Skill {
  const match = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(text)
  if (!match) throw new Error(`skills/${name}/SKILL.md has no frontmatter`)
  const description =
    /^description:\s*(.+)$/m
      .exec(match[1] ?? "")?.[1]
      ?.trim()
      .replace(/^"(.*)"$/, "$1") ?? ""
  return { name, description, body: match[2] ?? "" }
}
