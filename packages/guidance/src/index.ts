// The agent-facing text of Threadwrangler: one Markdown file per piece, loaded from imports.
// `guide(name)` parses a file once; the caller picks a section and fills its {{placeholders}}.
import { FILES, type GuidanceName, type HelpName } from "./files.ts"
import { parseFrontmatter } from "./frontmatter.ts"
import { Guide } from "./guide.ts"

export { FILES, type GuidanceName, type HelpName, type ToolName } from "./files.ts"
export { fill, Guide, type Item, type Values } from "./guide.ts"

const parsed = new Map<GuidanceName, Guide>()

export function guide(name: GuidanceName): Guide {
  let found = parsed.get(name)
  if (!found) {
    found = parseSource(name, FILES[name])
    parsed.set(name, found)
  }
  return found
}

// The help topic names, in the order the help tool lists them.
export function helpNames(): HelpName[] {
  return (Object.keys(FILES) as GuidanceName[]).filter((n): n is HelpName => n.startsWith("help/"))
}

// The help index: one line per topic, its name and when to load it (the file's description).
export function helpIndex(): string {
  return helpNames()
    .map((name) => `- \`${name.slice("help/".length)}\`: ${guide(name).meta.description}`)
    .join("\n")
}

// Parses one file's source. The name is the path without its folder's file extension.
export function parseSource(name: string, source: string): Guide {
  const { meta, body } = parseFrontmatter(name, source)
  return new Guide(name, meta, body)
}
