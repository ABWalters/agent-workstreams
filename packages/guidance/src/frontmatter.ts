// The frontmatter of a guidance file: YAML between two `---` lines. `name`, `title` and
// `description` are required; `max_chars` is optional. Any other key is an error, so a typo fails at
// load rather than being ignored.
import { parse } from "yaml"
import type { Meta } from "./guide.ts"

const KEYS = new Set(["name", "title", "description", "max_chars", "group", "tasks", "covers"])
const REQUIRED = ["name", "title", "description"] as const

export function parseFrontmatter(where: string, source: string): { meta: Meta; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n+([\s\S]*)$/.exec(source)
  if (!match) throw new Error(`${where} has no frontmatter`)
  let data: unknown
  try {
    data = parse(match[1] ?? "")
  } catch (error) {
    throw new Error(`${where}: frontmatter is not valid YAML: ${(error as Error).message}`)
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error(`${where} has no frontmatter`)
  }
  const fields = data as Record<string, unknown>
  for (const key of Object.keys(fields)) {
    if (!KEYS.has(key)) throw new Error(`${where}: unknown frontmatter key "${key}"`)
  }
  for (const key of REQUIRED) {
    if (typeof fields[key] !== "string" || fields[key] === "") {
      throw new Error(`${where}: frontmatter needs ${key}`)
    }
  }
  const maxChars = fields.max_chars
  if (maxChars !== undefined && !(typeof maxChars === "number" && maxChars > 0)) {
    throw new Error(`${where}: bad max_chars`)
  }
  for (const key of ["group", "tasks"]) {
    if (fields[key] !== undefined && typeof fields[key] !== "string") {
      throw new Error(`${where}: bad ${key}`)
    }
  }
  const covers = fields.covers
  if (
    covers !== undefined &&
    !(Array.isArray(covers) && covers.every((c) => typeof c === "string"))
  ) {
    throw new Error(`${where}: bad covers`)
  }
  return {
    meta: {
      name: fields.name as string,
      title: fields.title as string,
      description: fields.description as string,
      maxChars: maxChars as number | undefined,
      group: fields.group as string | undefined,
      tasks: fields.tasks as string | undefined,
      covers: (covers ?? []) as string[],
    },
    body: match[2] ?? "",
  }
}
