// A deploy replaces the Durable Object, but an open stream stays on the old instance, which is
// refused its storage. That stream must end, so the client reconnects and hears what was sent.
import { evictDurableObject, runInDurableObject } from "cloudflare:test"
import type { Hub } from "@threadwrangler/rules"
import { expect, test, vi } from "vitest"
import { agentToken, hubFor, mcpClient, post } from "./support.ts"

test("a push stream ends when its instance loses storage, and the reply still arrives", {
  timeout: 30_000,
}, async () => {
  const { token, owner } = await agentToken()
  let streams = 0
  const { client, events } = await mcpClient(token, (request) => {
    if (request.headers.get("mcp-method") === "events/stream") streams++
  })
  const stub = await hubFor()
  await runInDurableObject(stub, (instance) => {
    const { hub } = instance as unknown as { hub: Hub }
    hub.create({ id: "stale", title: "Stale", owner: null })
  })
  const subscription = await events.subscribe({
    name: "answers",
    arguments: { thread: "stale" },
    delivery: "push",
  })
  const next = subscription[Symbol.asyncIterator]().next()
  await vi.waitFor(() => expect(streams).toBe(1))
  const logged = vi.spyOn(console, "error")
  const storage = await runInDurableObject(stub, (_instance, state) =>
    vi.spyOn(state.storage.sql, "exec").mockImplementation(() => {
      throw new Error("Durable Object reset because its code was updated.")
    }),
  )
  await vi.waitFor(() => expect(streams).toBeGreaterThan(1), { timeout: 10_000 })
  expect(logged).toHaveBeenCalledWith(
    expect.objectContaining({ event: "streams_closed", where: "storage_lost" }),
  )
  // The new instance.
  storage.mockRestore()
  await evictDurableObject(stub)
  const reply = { items: [{ kind: "reply", text: "after the deploy" }] }
  expect((await owner("/api/threads/stale/batches", post(reply))).status).toBe(201)
  expect((await next).value?.data).toMatchObject({ thread: "stale", batch: 1 })
  await client.close()
})
