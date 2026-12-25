// The frontmatter of a guidance file: `key: value` lines between two `---` lines. Three keys are
// required (name, title, shown); `max_chars` is optional. Anything else is an error, so a typo in a
// key fails at load rather than being ignored.
import type { Meta } from "./guide.ts"

const KEYS = new Set(["name", "title", "shown", "max_chars"])

export function parseFrontmatter(where: string, source: string): { meta: Meta; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(source)
  if (!match) throw new Error(`${where} has no frontmatter`)
  const fields: Record<string, string> = {}
  for (const line of (match[1] ?? "").split("\n")) {
    // The formatter leaves a blank line after the opening fence, as the skills do.
    if (line.trim() === "") continue
    const pair = /^([a-z_]+):\s*(.*)$/.exec(line)
    if (!pair || !KEYS.has(pair[1] ?? ""))
      throw new Error(`${where}: bad frontmatter line "${line}"`)
    fields[pair[1] ?? ""] = (pair[2] ?? "").replace(/^"(.*)"$/, "$1")
  }
  for (const key of ["name", "title", "shown"]) {
    if (!fields[key]) throw new Error(`${where}: frontmatter needs ${key}`)
  }
  const maxChars = fields.max_chars === undefined ? undefined : Number(fields.max_chars)
  if (maxChars !== undefined && !(maxChars > 0)) throw new Error(`${where}: bad max_chars`)
  return {
    meta: {
      name: fields.name ?? "",
      title: fields.title ?? "",
      shown: fields.shown ?? "",
      maxChars,
    },
    body: match[2] ?? "",
  }
}
