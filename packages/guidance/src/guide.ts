// One guidance file: frontmatter, then Markdown in `##` sections, each with `###` items. The
// caller picks the section it needs and fills its {{placeholders}}; nothing is read from disk here.

export type Values = Record<string, string | number>

export type Meta = {
  name: string
  title: string
  // What the text covers and when an agent should load it. Feeds the help index.
  description: string
  // The most characters a rendered section may have (frontmatter `max_chars`).
  maxChars?: number
  // Help topics only: the heading it is listed under, the tasks that lead to it, and the components
  // and fences it explains.
  group?: string
  tasks?: string
  covers: string[]
}

export type Item = { title: string; body: string }

const PLACEHOLDER = /\{\{\s*([a-zA-Z][\w.]*)\s*\}\}/g

export class Guide {
  constructor(
    readonly path: string,
    readonly meta: Meta,
    private readonly body: string,
  ) {}

  // The body of one `##` section, with its placeholders filled. Its `###` items are included.
  section(heading: string, values: Values = {}): string {
    const found = sectionsOf(this.body, 2).find((s) => s.title === heading)
    if (!found) throw new Error(`${this.path}: no "## ${heading}" section`)
    return this.render(found.body, values)
  }

  // One `###` item of a `##` section, with its placeholders filled.
  item(heading: string, title: string, values: Values = {}): string {
    return this.render(this.findItem(heading, title).body, values)
  }

  // Whether the file has a `##` section with this heading.
  has(heading: string): boolean {
    return sectionsOf(this.body, 2).some((s) => s.title === heading)
  }

  // The `###` items of a `##` section, in order, as written (placeholders not filled).
  items(heading: string): Item[] {
    const found = sectionsOf(this.body, 2).find((s) => s.title === heading)
    if (!found) throw new Error(`${this.path}: no "## ${heading}" section`)
    return sectionsOf(found.body, 3)
  }

  // The whole body after the frontmatter, with its placeholders filled.
  whole(values: Values = {}): string {
    return this.render(this.body, values)
  }

  // The first mdx fence under each item of the "Examples" section: what an agent copies.
  examples(): { title: string; mdx: string }[] {
    if (!this.has("Examples")) return []
    return this.items("Examples").map((item) => {
      const mdx = mdxFence(item.body)
      if (mdx === undefined)
        throw new Error(`${this.path}: example "${item.title}" has no mdx fence`)
      return { title: item.title, mdx }
    })
  }

  private findItem(heading: string, title: string): Item {
    const item = this.items(heading).find((i) => i.title === title)
    if (!item) throw new Error(`${this.path}: no "### ${title}" under "## ${heading}"`)
    return item
  }

  private render(source: string, values: Values): string {
    const out = fill(this.path, source, values).trim()
    if (this.meta.maxChars !== undefined && out.length > this.meta.maxChars) {
      throw new Error(
        `${this.path}: ${out.length} characters, over max_chars ${this.meta.maxChars}`,
      )
    }
    return out
  }
}

// Replaces each {{name}} with its value. A name with no value fails: a typo or a value the caller
// forgot to pass shows up as an error, never as the raw braces in an agent's text.
export function fill(where: string, template: string, values: Values): string {
  return template.replace(PLACEHOLDER, (_, name: string) => {
    if (!(name in values)) throw new Error(`${where}: no value for {{${name}}}`)
    return String(values[name])
  })
}

// Splits a body at its headings of one level. Lines inside a code fence are never headings, so an
// example can show a `## ` line. Text before the first heading is dropped.
export function sectionsOf(body: string, level: 2 | 3): Item[] {
  const marker = "#".repeat(level) + " "
  const sections: Item[] = []
  let current: { title: string; lines: string[] } | undefined
  let fence: string | undefined
  for (const line of body.split("\n")) {
    const opening = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence !== undefined) {
      if (
        opening &&
        opening[0] === fence[0] &&
        opening.length >= fence.length &&
        line.trim() === opening
      ) {
        fence = undefined
      }
      current?.lines.push(line)
      continue
    }
    if (opening) fence = opening
    if (!fence && line.startsWith(marker) && !line.startsWith(marker + "#")) {
      if (current) sections.push({ title: current.title, body: current.lines.join("\n").trim() })
      current = { title: line.slice(marker.length).trim(), lines: [] }
      continue
    }
    current?.lines.push(line)
  }
  if (current) sections.push({ title: current.title, body: current.lines.join("\n").trim() })
  return sections
}

// The body of the first fence whose info string is `mdx`, whatever its length.
function mdxFence(body: string): string | undefined {
  const lines = body.split("\n")
  const start = lines.findIndex((l) => /^(`{3,})mdx\s*$/.test(l))
  if (start < 0) return undefined
  const ticks = /^(`{3,})/.exec(lines[start] ?? "")?.[1] ?? "```"
  const end = lines.findIndex((l, i) => i > start && l.trim() === ticks)
  if (end < 0) return undefined
  return lines.slice(start + 1, end).join("\n")
}
