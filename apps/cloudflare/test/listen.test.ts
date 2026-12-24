// A hosted subscription lapses when it stops asking, and must be heard again when it resumes.
import { runInDurableObject } from "cloudflare:test"
import { env } from "cloudflare:workers"
import type { Hub } from "@status-hub/rules"
import { expect, test, vi } from "vitest"
import { agentToken, mcpClient } from "./support.ts"

const object = () => env.HUB.get(env.HUB.idFromName("hub"))
const inHub = <T>(work: (hub: Hub) => T | Promise<T>) =>
  runInDurableObject(object(), (instance) => work((instance as unknown as { hub: Hub }).hub))

test("a polling subscription that resumes after a gap hears replies again", {
  timeout: 30_000,
}, async () => {
  const { token, owner } = await agentToken()
  const { client, events } = await mcpClient(token)
  await inHub((hub) => hub.create({ id: "gap", title: "Gap", owner: null }))
  const subscription = await events.subscribe({
    name: "answers",
    arguments: { workstream: "gap" },
    delivery: "poll",
  })
  const listening = () => inHub((hub) => hub.listenersOf("gap").length)
  await vi.waitFor(async () => expect(await listening()).toBe(1))
  await runInDurableObject(object(), (_instance, state) => {
    state.storage.sql.exec("UPDATE listeners SET seen_at = 0")
  })
  // Any request notices the lapse; the next poll must put the listener back.
  await (await owner("/api/home")).text()
  await vi.waitFor(async () => expect(await listening()).toBe(1), { timeout: 10_000 })
  await subscription.cancel()
  await client.close()
})
