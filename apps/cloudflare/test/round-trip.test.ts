// The whole path for real: email code, a Claude Code client sign-in, then the "you answered" event.
// Its own file, because the client's open poll would keep the object from being evicted.
import { expect, test } from "vitest"
import { agentToken, browser, mcpClient, post } from "./support.ts"

const reply = (text: string) => ({ items: [{ kind: "reply" as const, text }] })

// A whole OAuth sign-in and a held reply: over 3 s on a CI runner, so more than the default 5 s.
test("a signed-in agent hears that the owner answered, then reads the answer", {
  timeout: 30_000,
}, async () => {
  const { token, owner } = await agentToken()
  const { client, events } = await mcpClient(token)
  await client.callTool({
    name: "create_workstream",
    arguments: { id: "billing", title: "Billing" },
  })
  const subscription = await events.subscribe({
    name: "answers",
    arguments: { workstream: "billing" },
    delivery: "poll",
  })
  // The owner gets the shared viewer; anyone else is sent to sign in.
  const viewer = await owner("/w/billing")
  expect(await viewer.text()).toContain('<div id="app">')
  expect(viewer.headers.get("content-security-policy")).toContain("script-src 'self'")
  expect((await browser()("/w/billing")).status).toBe(302)
  const listed = (await (await owner("/api/home")).json()) as { home: { workstream: object }[] }
  expect(listed.home).toMatchObject([{ workstream: { id: "billing" } }])
  const sent = await owner("/api/w/billing/batches", post(reply("ship it")))
  expect(sent.status).toBe(201)
  // The viewer's Sent card has something to show at once.
  const view = (await (await owner("/api/workstreams/billing")).json()) as { sends: object[] }
  expect(view.sends).toMatchObject([{ items: [{ text: "ship it" }], holdUntil: null }])

  const event = await subscription[Symbol.asyncIterator]().next()
  expect(event.value?.data).toEqual({ workstream: "billing", batch: 1, count: 1 })
  expect(JSON.stringify(event.value)).not.toContain("ship it")
  const read = await client.callTool({
    name: "get_responses",
    arguments: { workstream: "billing" },
  })
  expect(JSON.stringify(read.content)).toContain("ship it")
  await subscription.cancel()
  await client.close()
})
