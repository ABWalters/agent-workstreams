import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { INSTRUCTIONS } from "../src/mcp/server.ts"
import { readSkill, SKILL_NAMES } from "../src/mcp/skills.ts"
import { tempHub } from "./support.ts"

const SESSION = "ses_cleanup"
const OTHER = "ses_worker"

describe("the skill files", () => {
  test("there are the two skills, each short and with a name that matches its folder", () => {
    expect(SKILL_NAMES).toEqual(["workstream-cleanup", "workstreams"])
    for (const name of SKILL_NAMES) {
      const skill = readSkill(name)
      expect(skill.description.length).toBeGreaterThan(40)
      expect(skill.body.split("\n").length).toBeLessThan(150)
    }
  })

  test("every mdx example in a skill passes the real validator", () => {
    const fixture = tempHub()
    try {
      fixture.hub.create({ title: "Examples", owner: null })
      let count = 0
      for (const name of SKILL_NAMES) {
        for (const match of readSkill(name).body.matchAll(/```mdx\n([\s\S]*?)\n```/g)) {
          count += 1
          expect(() =>
            fixture.hub.putBlock("examples", `ex-${count}`, match[1] ?? ""),
          ).not.toThrow()
        }
      }
      expect(count).toBeGreaterThanOrEqual(3)
    } finally {
      fixture.cleanup()
    }
  })

  test("the server instructions only point at the skills; they do not repeat them", () => {
    expect(INSTRUCTIONS.length).toBeLessThan(900)
    for (const name of SKILL_NAMES) expect(INSTRUCTIONS).toContain(`skill://${name}/SKILL.md`)
    expect(INSTRUCTIONS).not.toContain("create_workstream")
  })
})

describe("served over the stateless MCP endpoint", () => {
  let server: Server
  let client: Client
  let cleanup: () => void
  let hub: ReturnType<typeof tempHub>["hub"]
  let base: string

  beforeAll(async () => {
    const fixture = tempHub()
    hub = fixture.hub
    cleanup = fixture.cleanup
    server = createServer(
      createHandler({
        hub,
        viewerDir: "/nonexistent",
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1",
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    const port = (server.address() as { port: number }).port
    base = `http://127.0.0.1:${port}`
    client = new Client({ name: "skills-test", version: "1.0.0" })
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
  })

  afterAll(() => {
    void client.close()
    server.close()
    cleanup()
  })

  const call = (name: string, args: Record<string, unknown>, session = SESSION) =>
    client.callTool({ name, arguments: args, _meta: { "ai.opencode/sessionID": session } })
  const text = (r: { content: unknown }) => (r.content as { text: string }[])[0]?.text ?? ""

  test("skills/list and skills/get verify against the file, in the same stateless request each time", async () => {
    const skills = new SkillsClient(client)
    expect(skills.supported).toBe(true)
    for (let round = 0; round < 2; round++) {
      const { skills: listed } = await skills.list()
      expect(listed.map((s) => s.uri).sort()).toEqual([
        "skill://workstream-cleanup/SKILL.md",
        "skill://workstreams/SKILL.md",
      ])
      const entry = listed.find((s) => s.uri === "skill://workstreams/SKILL.md")
      if (!entry) throw new Error("missing entry")
      const file = await skills.read(entry)
      expect(file.body?.trim()).toBe(readSkill("workstreams").body.trim())
    }
  })

  test("a client on the 2025 handshake still connects and sees the skills capability", async () => {
    const response = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "legacy", version: "1" },
        },
      }),
    })
    expect(response.status).toBe(200)
    const body = await response.text()
    expect(body).toContain("status-hub")
    expect(body).toContain("io.modelcontextprotocol/skills")
  })

  test("the same skills are MCP prompts for clients without the extension", async () => {
    const listed = await client.listPrompts()
    expect(listed.prompts.map((p) => p.name).sort()).toEqual(SKILL_NAMES)
    const prompt = await client.getPrompt({ name: "workstream-cleanup" })
    const first = prompt.messages[0]?.content
    expect(first && "text" in first ? first.text : "").toBe(readSkill("workstream-cleanup").body)
  })

  test("peek reads without renewing the lease; a plain read does", async () => {
    hub.create({ title: "Held", id: "held", owner: "ses_root" })
    await call("get_page", { workstream: "held" }, OTHER)
    const worker = hub.view("held").holder
    expect(worker?.session).toBe(OTHER)

    await call("get_page", { workstream: "held", peek: true })
    await call("get_responses", { workstream: "held", peek: true })
    expect(hub.view("held").holder).toEqual(worker)

    await call("get_page", { workstream: "held" })
    expect(hub.view("held").holder?.session).toBe(SESSION)
  })

  test("cleanup tools never take the lease, and delete is guarded", async () => {
    hub.create({ title: "Spare", id: "spare", owner: "ses_root" })
    await call("rename_workstream", { workstream: "spare", title: "Spare page" })
    expect(hub.view("spare").holder).toBeNull()

    const early = await call("delete_workstream", { workstream: "spare", confirm: "spare" })
    expect(early.isError).toBe(true)
    expect(text(early)).toContain("archive spare first")

    await call("archive_workstream", { workstream: "spare", reason: "test page" })
    const listed = JSON.parse(text(await call("list_workstreams", {})))
    expect(listed.some((e: { id: string }) => e.id === "spare")).toBe(false)
    const shelved = JSON.parse(text(await call("list_workstreams", { state: "archived" })))
    expect(shelved.map((e: { id: string }) => e.id)).toEqual(["spare"])

    const wrong = await call("delete_workstream", { workstream: "spare", confirm: "yes" })
    expect(wrong.isError).toBe(true)
    expect(hub.get("spare").title).toBe("Spare page")

    await call("unarchive_workstream", { workstream: "spare" })
    await call("archive_workstream", { workstream: "spare", reason: "again" })
    const done = await call("delete_workstream", { workstream: "spare", confirm: "spare" })
    expect(done.isError).toBeFalsy()
    expect(() => hub.get("spare")).toThrow()
  })
})
