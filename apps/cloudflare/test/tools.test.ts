// The hosted hub has every agent tool, from the shared MCP server.
import { expect, test } from "vitest"
import { agentToken, mcpClient, post } from "./support.ts"

type Text = { content: { type: string; text?: string; data?: string }[]; isError?: boolean }
// A 1x1 PNG.
const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

test("an agent works a page through, and a nudge reaches its subscription", {
  timeout: 30_000,
}, async () => {
  const { token, owner } = await agentToken()
  const { client } = await mcpClient(token)
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = (await client.callTool({ name, arguments: args })) as Text
    expect(result.isError, `${name}: ${result.content[0]?.text}`).toBeFalsy()
    return result.content
  }

  const { tools } = await client.listTools()
  expect(tools.map((t) => t.name).sort()).toEqual([
    "archive_thread",
    "create_thread",
    "delete_thread",
    "finish_thread",
    "get_asset",
    "get_page",
    "get_responses",
    "help",
    "list_threads",
    "move_block",
    "notify",
    "put_asset",
    "put_block",
    "put_blocks",
    "remove_block",
    "rename_thread",
    "reply_to_comment",
    "resolve_comments",
    "set_state",
    "unarchive_thread",
  ])
  expect((await client.listPrompts()).prompts).toHaveLength(2)

  await call("help", { topics: ["asking"] })
  await call("create_thread", { id: "tools", title: "Tools" })
  await call("put_block", { thread: "tools", id: "one", mdx: "One." })
  await call("put_block", { thread: "tools", id: "two", mdx: "Two." })
  await call("move_block", { thread: "tools", id: "two", after: null })
  await call("remove_block", { thread: "tools", id: "one" })
  await call("notify", { thread: "tools", text: "Working." })
  await call("set_state", { thread: "tools", state: "active", summary: "Busy" })
  const [stored] = await call("put_asset", { thread: "tools", name: "a.png", base64: PNG })
  const name = /as ([0-9a-f]{12}\.png)/.exec(stored?.text ?? "")?.[1] as string
  await call("put_block", {
    thread: "tools",
    id: "shot",
    mdx: `<Image asset="${name}" alt="A dot" />`,
  })
  const picture = await call("get_asset", { thread: "tools", asset: name })
  expect(picture[1]?.data).toBe(PNG)
  const served = await owner(`/api/threads/tools/assets/${name}`)
  expect(served.headers.get("content-security-policy")).toContain("sandbox")
  expect(served.headers.get("cache-control")).toBe("private, max-age=31536000, immutable")
  const page = (await (await owner("/api/threads/tools")).json()) as { sizes: object }
  expect(page.sizes).toEqual({ [name]: { width: 1, height: 1 } })
  expect((await served.arrayBuffer()).byteLength).toBeGreaterThan(0)
  const comment = { items: [{ kind: "comment", block: "two", text: "Why?" }] }
  expect((await owner("/api/threads/tools/batches", post(comment))).status).toBe(201)
  await call("resolve_comments", { thread: "tools", block: "two" })
  await call("rename_thread", { thread: "tools", title: "All tools" })
  await call("finish_thread", { thread: "tools", summary: "Done" })
  await call("list_threads")
  await call("archive_thread", { thread: "tools", reason: "tested", force: true })
  await call("unarchive_thread", { thread: "tools" })
  await call("archive_thread", { thread: "tools", reason: "tested", force: true })
  await call("delete_thread", { thread: "tools", confirm: "tools" })
  expect((await owner("/api/threads/tools")).status).toBe(404)
  await client.close()
})
