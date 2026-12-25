import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { join, relative } from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import {
  FILES,
  fill,
  type GuidanceName,
  guide,
  helpGroups,
  helpIndex,
  parseSource,
  type ToolName,
} from "@threadwrangler/guidance"
import { allTopics, overview, toolText } from "@threadwrangler/mcp"
import { COMPONENTS } from "../packages/pages/src/mdx.ts"
import { nudgeText } from "../packages/rules/src/hub/stale.ts"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

const TEXT = join(import.meta.dir, "../packages/guidance/text")

// Every .md under text/, named as the registry names it: folder/name, without the extension.
function filesOnDisk(dir = TEXT): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) return filesOnDisk(path)
    if (!entry.endsWith(".md") || entry === "README.md") return []
    return [relative(TEXT, path).replace(/\.md$/, "")]
  })
}

const TOOLS = Object.keys(FILES)
  .filter((name) => name.startsWith("tools/"))
  .map((name) => name.slice("tools/".length) as ToolName)

describe("the guidance files", () => {
  test("every Markdown file on disk is registered, and every registered file is on disk", () => {
    expect(Object.keys(FILES).sort()).toEqual(filesOnDisk().sort())
  })

  test("each file's name matches its file name, and it has a title and a description", () => {
    for (const name of Object.keys(FILES) as GuidanceName[]) {
      const { meta } = guide(name)
      expect(meta.name).toBe(name.slice(name.indexOf("/") + 1))
      expect(meta.title.length).toBeGreaterThan(0)
      expect(meta.description.length).toBeGreaterThan(20)
    }
  })

  test("the task index and the grouped list name every topic", () => {
    for (const topic of allTopics()) {
      const { tasks, group } = guide(`help/${topic.name}` as GuidanceName).meta
      expect(group).toBeTruthy()
      expect(helpIndex()).toContain(`- ${tasks} → \`${topic.name}\``)
      expect(helpGroups()).toContain(`- \`${topic.name}\`: ${tasks}`)
    }
  })

  // Claude Code cuts a tool description at 2048 characters.
  test("the help description, task index included, is not cut off", () => {
    expect(toolText("help").description.length).toBeLessThanOrEqual(2048)
  })

  test("every component and fence an agent may write is covered by exactly one topic", () => {
    const writable = Object.entries(COMPONENTS)
      .filter(([, spec]) => spec.agent)
      .map(([name]) => name)
    const fences = ["mermaid", "gherkin", "svg", "diff", "code"]
    const covered = allTopics().flatMap((topic) =>
      guide(`help/${topic.name}` as GuidanceName).meta.covers.map((item) => ({ item, topic })),
    )
    expect(covered.map((c) => c.item).sort()).toEqual([...writable, ...fences].sort())
    for (const { item, topic } of covered) expect(topic.body).toContain(item)
  })

  test("every topic a guidance file or skill names exists", () => {
    const skills = join(import.meta.dir, "../skills")
    const texts = [
      ...Object.values(FILES),
      ...readdirSync(skills).map((dir) => readFileSync(join(skills, dir, "SKILL.md"), "utf8")),
    ]
    const names = allTopics().map((topic) => topic.name)
    // `topic "x"`, `topic \`x\``, `topics ["x", "y"]`
    const named = texts.flatMap((text) =>
      [...text.matchAll(/topics? (\[[^\]]*\]|["`][a-z]+["`])/g)].flatMap((m) =>
        (m[1] ?? "").match(/[a-z]+/g),
      ),
    )
    expect(named.length).toBeGreaterThan(10)
    for (const name of named) expect(names).toContain(name as string)
  })

  test("with no topics, help gives the starter page and the groups", () => {
    expect(overview()).toContain("```mdx")
    expect(overview()).toContain("## Ask and hear back")
  })

  test("a placeholder with no value fails, so the braces never reach an agent", () => {
    expect(() => fill("x.md", "one {{limit.typo}}", { "limit.question": 90 })).toThrow(
      "no value for {{limit.typo}}",
    )
    expect(fill("x.md", "one {{limit.question}}", { "limit.question": 90 })).toBe("one 90")
  })

  test("a file that breaks the frontmatter rules fails to load", () => {
    const body = "\n\n## Text\n\nBody.\n"
    expect(() => parseSource("x", `---\nnmae: x\ntitle: T\ndescription: d\n---${body}`)).toThrow(
      'unknown frontmatter key "nmae"',
    )
    expect(() => parseSource("x", `---\ntitle: T\ndescription: d\n---${body}`)).toThrow(
      "needs name",
    )
    expect(() => parseSource("x", `---\nname: x\ntitle: T\n---${body}`)).toThrow(
      "needs description",
    )
    expect(() => parseSource("x", "no frontmatter here")).toThrow("no frontmatter")
  })

  test("max_chars is enforced on what a section renders", () => {
    const file = parseSource(
      "x",
      "---\nname: x\ntitle: T\ndescription: d\nmax_chars: 10\n---\n\n## Text\n\nThis is longer than ten.\n",
    )
    expect(() => file.section("Text")).toThrow("over max_chars 10")
  })

  test("every help topic and every tool description renders with the app's values", () => {
    expect(allTopics().length).toBe(15)
    for (const topic of allTopics()) expect(topic.body).not.toContain("{{")
    for (const tool of TOOLS) {
      const { description } = toolText(tool)
      expect(description).not.toContain("{{")
      expect(description.length).toBeGreaterThan(20)
    }
  })

  test("the nudge prompt names the thread, how long it idled, and what to do", () => {
    const auto = nudgeText("Ship the form", "ship-form", 45, true)
    expect(auto).toContain('"Ship the form" (ship-form) has had no update from you for 45 min')
    expect(auto).toContain("Say where it stands.")
    expect(auto).toContain('Page: get_page("ship-form").')
    expect(nudgeText("T", "t", 3, false)).toContain("The user asks where it stands.")
  })
})

describe("every tool takes its descriptions from its file, as an agent sees them", () => {
  let server: Server
  let client: Client
  let cleanup: () => void
  let listed: Awaited<ReturnType<Client["listTools"]>>["tools"]

  beforeAll(async () => {
    const fixture = tempHub()
    cleanup = fixture.cleanup
    server = createServer(
      createHandler({
        hub: fixture.hub,
        viewerDir: "/nonexistent",
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1",
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    const port = (server.address() as { port: number }).port
    client = new Client({ name: "guidance-test", version: "1.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
    listed = (await client.listTools()).tools
  })

  afterAll(async () => {
    await client.close()
    server.close()
    cleanup()
  })

  test("the server offers exactly the tools that have a file", () => {
    expect(listed.map((t) => t.name).sort()).toEqual([...TOOLS].sort())
  })

  test("each tool's description is its file's Description section", () => {
    for (const tool of listed) {
      expect(tool.description).toBe(toolText(tool.name as ToolName).description)
    }
  })

  test("each described parameter, and each described nested field, is its file's text", () => {
    let checked = 0
    for (const tool of listed) {
      const text = toolText(tool.name as ToolName)
      const props = (tool.inputSchema.properties ?? {}) as Record<string, Record<string, unknown>>
      for (const [name, schema] of Object.entries(props)) {
        if (typeof schema.description === "string") {
          expect(schema.description).toBe(text.param(name))
          checked += 1
        }
        const items = schema.items as { properties?: Record<string, { description?: string }> }
        for (const [nested, nestedSchema] of Object.entries(items?.properties ?? {})) {
          if (nestedSchema.description) {
            expect(nestedSchema.description).toBe(text.param(`${name}.${nested}`))
            checked += 1
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(40)
  })

  test("every parameter a file describes is in the tool's schema", () => {
    for (const tool of listed) {
      const props = Object.keys(tool.inputSchema.properties ?? {})
      const file = guide(`tools/${tool.name}` as GuidanceName)
      if (!file.has("Parameters")) continue
      for (const item of file.items("Parameters")) {
        expect(props).toContain(item.title.split(".")[0] ?? "")
      }
    }
  })
})
