// The hosted server sends the agent text from packages/guidance. Wrangler bundles those Markdown files
// as text modules, so this checks the words that reach an agent inside the Worker's runtime.
import { INSTRUCTIONS, toolText } from "@threadwrangler/mcp"
import { expect, test } from "vitest"
import { agentToken, mcpClient } from "./support.ts"

test("the hosted server's instructions and tool descriptions are the guidance files' text", async () => {
  const { token } = await agentToken()
  const { client } = await mcpClient(token)
  expect(client.getInstructions()).toBe(INSTRUCTIONS)

  const { tools } = await client.listTools()
  const put = tools.find((t) => t.name === "put_block")
  expect(put?.description).toBe(toolText("put_block").description)
  const props = (put?.inputSchema.properties ?? {}) as Record<string, { description?: string }>
  expect(props.thread?.description).toBe(toolText("put_block").param("thread"))

  const help = await client.callTool({ name: "help", arguments: { topics: ["limits"] } })
  const text = (help.content as { text: string }[])[0]?.text ?? ""
  expect(text).toContain("# Length limits")
  expect(text).toContain("A thread title: one line, 80 characters.")
})
