// Agents write pages over MCP; the owner reads them over the API.
import { expect, test } from "vitest"
import { agentToken, browser, mcpClient } from "./support.ts"

type Text = { content: { text: string }[]; isError?: boolean }

test("an agent writes a page and the owner reads its view; a bad block changes nothing", async () => {
  const { token, owner } = await agentToken()
  const { client } = await mcpClient(token)
  const call = async (name: string, args: Record<string, unknown>) =>
    (await client.callTool({ name, arguments: args })) as Text

  await call("create_workstream", { id: "page", title: "Page" })
  const ask =
    '<Ask question="Ship it?">\n  <Option id="yes">Yes</Option>\n  <Option id="no">No</Option>\n</Ask>'
  const written = await call("put_blocks", {
    workstream: "page",
    blocks: [
      { id: "intro", mdx: "## Where this stands\n\nAll green." },
      { id: "ship", mdx: ask },
      // Diagrams are rendered inside the Worker.
      { id: "flow", mdx: "```mermaid\nflowchart LR\n  a --> b\n```" },
    ],
  })
  expect(written.isError).toBeFalsy()

  const refused = await call("put_blocks", {
    workstream: "page",
    blocks: [
      { id: "intro", mdx: "Changed" },
      { id: "bad", mdx: "<Nope />" },
    ],
  })
  expect(refused.isError).toBe(true)

  // A finished Decision has nowhere to go yet, so it is refused rather than dropped.
  const settled = await call("put_blocks", {
    workstream: "page",
    blocks: [
      {
        id: "intro",
        mdx: '<Decision question="Font?" by="you" at="2026-12-21T14:40" actedOn="https://example.com/1">A</Decision>',
      },
    ],
  })
  expect(settled.content[0]?.text).toContain("settled Decision")

  const page = JSON.parse((await call("get_page", { workstream: "page" })).content[0]?.text ?? "")
  expect(page.blocks.map((b: { id: string }) => b.id)).toEqual(["intro", "ship", "flow"])
  expect(page.blocks[0].mdx).toContain("All green.")

  const view = (await (await owner("/api/workstreams/page")).json()) as {
    turn: { turn: string }
    blocks: { kind: string; answered: boolean }[]
  }
  expect(view.turn.turn).toBe("you")
  expect(view.blocks).toHaveLength(3)
  expect(view.blocks[1]).toMatchObject({ answered: false, interactive: { type: "ask" } })

  expect((await browser()("/api/workstreams/page")).status).toBe(401)
  expect((await owner("/api/workstreams/nothing")).status).toBe(404)

  await call("put_blocks", { workstream: "page", blocks: [{ id: "ship", mdx: "" }] })
  const after = JSON.parse((await call("get_page", { workstream: "page" })).content[0]?.text ?? "")
  expect(after.blocks.map((b: { id: string }) => b.id)).toEqual(["intro", "flow"])
  await client.close()
})
