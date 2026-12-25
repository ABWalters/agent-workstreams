// Two accounts never reach each other. Only OWNER_EMAIL may use a hub today, so each request here
// is made while the rule allows the account that sends it.
import { env } from "cloudflare:workers"
import { expect, test } from "vitest"
import { agentToken, appToken, browser, hubFor, mcpClient, post } from "./support.ts"

const ONE = "owner@example.com"
const TWO = "second@example.com"

async function allowing<T>(email: string, work: () => Promise<T>): Promise<T> {
  const was = env.OWNER_EMAIL
  env.OWNER_EMAIL = email
  try {
    return await work()
  } finally {
    env.OWNER_EMAIL = was
  }
}

type Sent = Parameters<ReturnType<typeof browser>>[1]

// Signs an address in all three ways: a browser, the app and an agent.
async function account(email: string) {
  const { agent, app } = await allowing(email, async () => ({
    agent: await agentToken(),
    app: await appToken(),
  }))
  return {
    browser: (path: string, init?: Sent) => allowing(email, () => agent.owner(path, init)),
    app: (path: string) =>
      allowing(email, () => browser()(path, { headers: { authorization: `Bearer ${app.token}` } })),
    tool: (name: string) =>
      allowing(email, async () => {
        const { client } = await mcpClient(agent.token)
        return JSON.stringify(await client.callTool({ name, arguments: {} }))
      }),
  }
}

const threads = async (res: Response) =>
  ((await res.json()) as { title: string }[]).map((t) => t.title)

test("each account has its own hub, however it comes in", { timeout: 60_000 }, async () => {
  const one = await account(ONE)
  const two = await account(TWO)
  expect((await hubFor(ONE)).id.toString()).not.toBe((await hubFor(TWO)).id.toString())

  const made = await one.browser("/api/threads", post({ id: "same", title: "Secret of one" }))
  expect(made.status).toBe(201)

  // Browser, app and agent of the second account see none of it, even by its id.
  expect(await threads(await two.browser("/api/threads"))).toEqual([])
  expect(await threads(await two.app("/api/threads"))).toEqual([])
  expect((await two.browser("/api/threads/same")).status).toBe(404)
  expect((await two.app("/api/threads/same")).status).toBe(404)
  expect(await two.tool("list_threads")).not.toContain("Secret of one")
  // The first account's own do.
  expect(await threads(await one.app("/api/threads"))).toEqual(["Secret of one"])
  expect(await one.tool("list_threads")).toContain("Secret of one")

  // The same id is free for the second, and writing it leaves the first alone.
  const own = await two.browser("/api/threads", post({ id: "same", title: "Of two" }))
  expect(own.status).toBe(201)
  expect(await threads(await one.browser("/api/threads"))).toEqual(["Secret of one"])
})

test("nothing in a request chooses the account", async () => {
  const one = await account(ONE)
  const two = await account(TWO)
  await one.browser("/api/threads", post({ id: "mine", title: "Mine" }))
  const id = await env.DB.prepare("SELECT id FROM hub_account WHERE email = ?")
    .bind(ONE)
    .first<string>("id")
  const forged = { "x-hub-principal": "owner", "x-account": id as string }
  for (const path of [`/api/threads?account=${id}`, "/api/threads"]) {
    expect(await threads(await two.browser(path, { headers: forged }))).not.toContain("Mine")
  }
  expect((await browser()("/api/threads", { headers: forged })).status).toBe(401)
})

test("the live stream carries only the account's own changes", { timeout: 60_000 }, async () => {
  const one = await account(ONE)
  const two = await account(TWO)
  const stream = await two.browser("/events")
  const reader = (stream.body as ReadableStream<Uint8Array>).getReader()
  const next = async () => new TextDecoder().decode((await reader.read()).value)
  expect(await next()).toContain(": connected")
  await one.browser("/api/threads", post({ id: "quiet", title: "Quiet" }))
  await two.browser("/api/threads", post({ id: "heard", title: "Heard" }))
  const first = await next()
  expect(first).toContain("heard")
  expect(first).not.toContain("quiet")
  await reader.cancel()
})

test("signing everyone out keeps each account's hub", async () => {
  const before = (await hubFor(ONE)).id.toString()
  await env.DB.batch([
    env.DB.prepare("DELETE FROM verification"),
    env.DB.prepare("DELETE FROM user"),
  ])
  expect((await hubFor(ONE)).id.toString()).toBe(before)
})
