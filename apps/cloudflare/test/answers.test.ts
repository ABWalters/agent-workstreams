// Answering from the viewer, and the delivery of what was sent across restarts and repeats.
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { fingerprintOf, type WorkstreamView } from "@status-hub/contract"
import type { Hub } from "@status-hub/rules"
import { beforeEach, expect, test } from "vitest"
import { freshBudget, post, signIn } from "./support.ts"

const object = () => env.HUB.get(env.HUB.idFromName("hub"))
const inHub = <T>(work: (hub: Hub) => T | Promise<T>) =>
  runInDurableObject(object(), (instance) => work((instance as unknown as { hub: Hub }).hub))
const make = (id: string, owner: string | null = null) =>
  inHub((hub) => {
    hub.create({ id, title: id, owner })
    hub.putBlocks(id, [
      {
        id: "ship",
        mdx: '<Ask question="Ship it?">\n  <Option id="yes">Yes</Option>\n  <Option id="no">No</Option>\n</Ask>',
      },
    ])
  })
const ULID = "01J00000000000000000000000"
const reply = (text: string, id?: string) => ({
  ...(id ? { id } : {}),
  items: [{ kind: "reply", text }],
})
const pastTheHold = () => new Promise((done) => setTimeout(done, 300))

beforeEach(async () => {
  await freshBudget().catch(() => {})
})

// First: a response body a test leaves unread keeps the object from being evicted.
test("a reply held across a restart is delivered to the agent that asks again", async () => {
  await make("restart", "ses_a")
  await inHub((hub) => hub.submitBatch("restart", reply("kept").items))
  await evictDurableObject(object())
  await pastTheHold()
  await runDurableObjectAlarm(object())
  const read = await inHub(async (hub) => {
    await hub.listen("sub-1", "restart", "ses_a")
    return hub.answersAfter("restart", "ses_a", "0")
  })
  expect(read.events.map((e) => e.data.batch)).toEqual([1])
})

test("an answer can be undone while held; sent again, the agent reads it", async () => {
  await make("ask")
  const { go } = await signIn()
  const view = async () => (await (await go("/api/workstreams/ask")).json()) as WorkstreamView
  const block = (await view()).blocks[0]
  if (!block) throw new Error("no block")
  const answer = {
    items: [
      { kind: "answer", block: "ship", choice: ["yes"], fingerprint: fingerprintOf(block) },
      { kind: "comment", block: "ship", quote: "Ship", text: "after lunch" },
    ],
  }
  const first = (await (await go("/api/w/ask/batches", post(answer))).json()) as {
    batch: string
    holdMs: number
  }
  expect(first.holdMs).toBeGreaterThan(0)
  const undone = await go(`/api/batches/${first.batch}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
  })
  expect(undone.status).toBe(204)
  expect((await view()).blocks[0]?.answered).toBe(false)

  expect((await go("/api/w/ask/batches", post(answer))).status).toBe(201)
  const sent = await view()
  expect(sent.blocks[0]).toMatchObject({ answered: true, chosen: ["yes"] })
  expect(sent.blocks[0]?.comments).toHaveLength(1)
  await pastTheHold()
  const read = await inHub((hub) => hub.responses({ workstream: "ask" }))
  expect(read.responses.map((r) => r.kind)).toEqual(["answer", "comment"])
  const late = await go(`/api/batches/${sent.sends[0]?.id}`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
  })
  expect(late.status).toBe(409)
})

test("the viewer marks pages read, snoozes and archives", async () => {
  await make("shelf")
  const { go } = await signIn()
  expect((await go("/api/workstreams/shelf/reads", post({ action: "open" }))).status).toBe(204)
  const snooze = post({ action: "snooze", until: "reply" })
  expect((await go("/api/workstreams/shelf/shelf", snooze)).status).toBe(204)
  const home = (await (await go("/api/home")).json()) as { away: { workstream: { id: string } }[] }
  expect(home.away.map((e) => e.workstream.id)).toContain("shelf")
  expect((await go("/api/workstreams/shelf/shelf", post({ action: "undo" }))).status).toBe(204)
})

test("the live stream says what changed", async () => {
  await make("live")
  const { go } = await signIn()
  const stream = await go("/events")
  expect(stream.headers.get("content-type")).toBe("text/event-stream")
  const reader = (stream.body as ReadableStream<Uint8Array>).getReader()
  const next = async () => new TextDecoder().decode((await reader.read()).value)
  expect(await next()).toContain("connected")
  await go("/api/w/live/batches", post(reply("hi")))
  expect(await next()).toContain('"workstream":"live"')
  await reader.cancel()
})

test("a repeated send delivers once", async () => {
  await make("twice")
  const { go } = await signIn()
  await inHub((hub) => hub.listen("sub-2", "twice", ""))
  const send = async (text: string) => go("/api/w/twice/batches", post(reply(text, ULID)))
  const first = (await (await send("once")).json()) as { batch: string }
  const again = (await (await send("once")).json()) as { batch: string }
  expect(again.batch).toBe(first.batch)
  expect((await send("other")).status).toBe(409)
  await pastTheHold()
  await runDurableObjectAlarm(object())
  const read = () => inHub((hub) => hub.answersAfter("twice", "", "0"))
  expect((await read()).events.map((e) => e.eventId)).toEqual(["twice:1"])
  expect((await read()).events.map((e) => e.eventId)).toEqual(["twice:1"])
})

test("a subscription that stops asking passes its reply to another", async () => {
  await make("moved", "ses_a")
  await inHub(async (hub) => {
    await hub.listen("sub-a", "moved", "ses_a")
    await hub.listen("sub-b", "moved", "ses_b")
    hub.submitBatch("moved", reply("kept").items)
  })
  await pastTheHold()
  const before = await inHub((hub) => hub.answersAfter("moved", "ses_b", "0"))
  expect(before.events).toEqual([])
  await runInDurableObject(object(), (_instance, state) => {
    state.storage.sql.exec("UPDATE listeners SET seen_at = 0 WHERE id = 'sub-a'")
  })
  // Any request notices the lapse.
  const { go } = await signIn()
  await go("/api/home")
  const after = await inHub((hub) => hub.answersAfter("moved", "ses_b", before.cursor))
  expect(after.events.map((e) => e.data.count)).toEqual([1])
})
