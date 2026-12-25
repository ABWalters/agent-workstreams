// What reaches Workers Logs: the steps of a send, and nothing anyone wrote.
import { runInDurableObject } from "cloudflare:test"
import { env } from "cloudflare:workers"
import type { Hub } from "@threadwrangler/rules"
import { expect, test, vi } from "vitest"
import { agentToken, hubFor, mcpClient, post } from "./support.ts"

const inHub = async <T>(work: (hub: Hub) => T | Promise<T>) =>
  runInDurableObject(await hubFor(), (instance) => work((instance as unknown as { hub: Hub }).hub))

const CANARY = "canary-content"

test("a send and its reader are logged without content, emails or tokens", {
  timeout: 30_000,
}, async () => {
  const printed: unknown[] = []
  const spies = (["log", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation((...args) => {
      printed.push(...args)
    }),
  )
  const { token, owner } = await agentToken()
  const { client, events } = await mcpClient(token)
  await inHub((hub) => {
    hub.create({ id: "logged", title: "Logged", owner: null })
    hub.putBlocks("logged", [{ id: "note", mdx: `Page ${CANARY}` }])
  })
  const subscription = await events.subscribe({
    name: "answers",
    arguments: { thread: "logged" },
    delivery: "poll",
  })
  const sent = await owner(
    "/api/threads/logged/batches",
    post({ items: [{ kind: "reply", text: `reply ${CANARY}` }] }),
  )
  expect(sent.status).toBe(201)
  const lines = () => printed.filter((l) => typeof l === "object") as { event: string }[]
  await vi.waitFor(() => expect(lines().map((l) => l.event)).toContain("routed"), {
    timeout: 10_000,
  })
  await client.callTool({ name: "get_responses", arguments: { thread: "logged" } })
  await subscription.cancel()
  await client.close()
  for (const spy of spies) spy.mockRestore()

  expect(lines().map((l) => l.event)).toEqual(
    expect.arrayContaining(["subscribed", "send_stored", "routed", "read"]),
  )
  // The dev sender prints the code mail; it is not part of a production build.
  const all = JSON.stringify(printed.filter((l) => !String(l).includes("dev-sender")))
  for (const secret of [CANARY, env.OWNER_EMAIL, token]) expect(all).not.toContain(secret)
})
