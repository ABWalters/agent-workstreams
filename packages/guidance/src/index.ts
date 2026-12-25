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

const topicName = (name: HelpName) => name.slice("help/".length)

// The index by task: one line per topic. Goes into the help tool's description.
export function helpIndex(): string {
  return helpNames()
    .map((name) => `- ${guide(name).meta.tasks} → \`${topicName(name)}\``)
    .join("\n")
}

// The same topics under their group headings. What `help` with no topics lists.
export function helpGroups(): string {
  const groups = new Map<string, string[]>()
  for (const name of helpNames()) {
    const { group = "", tasks, covers } = guide(name).meta
    const what = covers.length ? ` (${covers.join(", ")})` : ""
    const line = `- \`${topicName(name)}\`: ${tasks}${what}`
    groups.set(group, [...(groups.get(group) ?? []), line])
  }
  return [...groups].map(([group, lines]) => `## ${group}\n\n${lines.join("\n")}`).join("\n\n")
}

// The topic that explains a component or fence.
export function topicCovering(item: string): string | undefined {
  const found = helpNames().find((name) => guide(name).meta.covers.includes(item))
  return found && topicName(found)
}

// Parses one file's source. The name is the path without its folder's file extension.
export function parseSource(name: string, source: string): Guide {
  const { meta, body } = parseFrontmatter(name, source)
  return new Guide(name, meta, body)
}
