import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { allTopics, findTopic, INSTRUCTIONS, renderTopic, topicFor } from "@threadwrangler/mcp"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// The examples in help are the MDX the agent copies. Each one must pass the same validator a
// put_block call uses, so a rule change that breaks an example fails here.
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("pixels"),
])

let files: string
beforeAll(() => {
  files = mkdtempSync(join(tmpdir(), "threadwrangler-help-"))
  writeFileSync(join(files, "screenshot.png"), PNG)
  writeFileSync(join(files, "card.html"), "<!doctype html><p>card</p>")
  writeFileSync(join(files, "changes.diff"), "--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b\n")
})
afterAll(() => rmSync(files, { recursive: true, force: true }))

// The help examples name placeholder paths; they point at the files above for the check.
const materialize = (mdx: string) => mdx.replaceAll("/abs/path/to", files)

describe("help examples pass the real validator", () => {
  const cases = allTopics().flatMap((topic) =>
    topic.examples.map((example) => [topic.name, example.title, example.mdx] as const),
  )

  test("there is at least one example to check", () => {
    expect(cases.length).toBeGreaterThan(5)
  })

  for (const [topic, title, mdx] of cases) {
    test(`${topic}: ${title}`, () => {
      const fixture = tempHub()
      try {
        fixture.hub.create({ title: "Examples", owner: null })
        expect(() => fixture.hub.putBlock("examples", "example", materialize(mdx))).not.toThrow()
      } finally {
        fixture.cleanup()
      }
    })
  }
})

describe("the help text", () => {
  test("a topic renders its examples in a fence that cannot close early", () => {
    const topic = findTopic("diagrams")
    if (!topic) throw new Error("no diagrams topic")
    const diagrams = renderTopic(topic)
    expect(diagrams).toContain("````mdx")
    expect(diagrams).toContain("```mermaid")
  })

  test("topic names are matched without case or spaces, and unknown ones are not found", () => {
    expect(findTopic(" Asking ")?.name).toBe("asking")
    expect(findTopic(" Start ")?.name).toBe("start")
    expect(findTopic("nope")).toBeUndefined()
  })

  test("a validation error points at the topic that explains its rule", () => {
    expect(topicFor('block "x" line 2: <Ask> needs at least two <Option>s')).toBe("asking")
    expect(topicFor('block "x" line 1: <Image> needs exactly one of file= or svg=')).toBe("images")
    expect(topicFor('block "x" line 3: mermaid unknown diagram type')).toBe("diagrams")
    expect(topicFor('block "x" line 1: <Steps> needs at least one <Step>')).toBe("work")
    expect(topicFor('block "x" line 2: gherkin a Scenario needs a Then step')).toBe("requirements")
    expect(topicFor('block "x" line 1: <WorkInProgress> must be the whole block')).toBe("work")
    expect(topicFor('block "x" line 1: <Decision> needs by=')).toBe("asking")
    expect(topicFor('block "x" line 1: <Chart> is not an allowed component')).toBe("start")
  })

  test("the server instructions are short and point at help", () => {
    expect(INSTRUCTIONS.length).toBeLessThan(2000)
    expect(INSTRUCTIONS).toContain("help")
    expect(INSTRUCTIONS).toContain("skill://threads/SKILL.md")
  })
})

describe("agents read help and page links over MCP", () => {
  let server: Server
  let client: Client
  const publicUrl = "http://hub.test:8780"

  beforeAll(async () => {
    const fixture = tempHub()
    server = createServer(
      createHandler({
        hub: fixture.hub,
        viewerDir: files,
        allowed: allowedHosts("127.0.0.1"),
        publicUrl,
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    const port = (server.address() as { port: number }).port
    client = new Client({ name: "help-test", version: "1.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
  })

  afterAll(async () => {
    await client.close()
    server.close()
  })

  const text = (result: { content: unknown }) =>
    (result.content as { text: string }[])[0]?.text ?? ""
  const meta = { "ai.opencode/sessionID": "ses_help_test" }

  test("help lists the topics, and returns one topic with its examples", async () => {
    const list = await client.callTool({ name: "help", arguments: {}, _meta: meta })
    expect(text(list)).toContain("asking")
    const one = await client.callTool({
      name: "help",
      arguments: { topics: ["asking"] },
      _meta: meta,
    })
    expect(text(one)).toContain("<Ask question=")
    expect(one.isError).toBeFalsy()
  })

  test("one call reads several topics, in the order asked", async () => {
    const both = await client.callTool({
      name: "help",
      arguments: { topics: ["limits", "asking"] },
      _meta: meta,
    })
    const body = text(both)
    expect(both.isError).toBeFalsy()
    expect(body.indexOf("# Length limits")).toBeLessThan(body.indexOf("# Asking the user"))
  })

  test("an unknown topic is an error that lists the topics", async () => {
    const result = await client.callTool({
      name: "help",
      arguments: { topics: ["nope"] },
      _meta: meta,
    })
    expect(result.isError).toBe(true)
    expect(text(result)).toContain("Topics: ")
  })

  test("invalid MDX names the topic to read", async () => {
    await client.callTool({
      name: "create_thread",
      arguments: { title: "Hints" },
      _meta: meta,
    })
    const bad = await client.callTool({
      name: "put_block",
      arguments: {
        thread: "hints",
        id: "decide",
        mdx: `<Ask question="Which?">\n  <Option id="a">Only one</Option>\n</Ask>`,
      },
      _meta: meta,
    })
    expect(bad.isError).toBe(true)
    expect(text(bad)).toContain('See help for topic "asking"')
  })

  test("a thread and an Ask return the page URL for the user", async () => {
    const created = await client.callTool({
      name: "create_thread",
      arguments: { title: "Links" },
      _meta: meta,
    })
    expect(text(created)).toContain(`"page": "${publicUrl}/thread/links"`)
    const asked = await client.callTool({
      name: "put_block",
      arguments: {
        thread: "links",
        id: "decide",
        mdx: `<Ask question="Which?">\n  <Option id="a">A</Option>\n  <Option id="b">B</Option>\n</Ask>`,
      },
      _meta: meta,
    })
    expect(text(asked)).toContain(`${publicUrl}/thread/links`)
  })
})
