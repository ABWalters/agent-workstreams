// The "you answered" delivery across restarts and repeats.
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test"
import { env } from "cloudflare:workers"
import { expect, test } from "vitest"

const hub = () => env.HUB.get(env.HUB.idFromName("hub"))
const ULID = "01J00000000000000000000000"
const reply = (text: string, id?: string) => ({
  ...(id ? { id } : {}),
  items: [{ kind: "reply" as const, text }],
})
const pastTheHold = () => new Promise((done) => setTimeout(done, 250))

const batches = () =>
  runInDurableObject(hub(), (_object, state) =>
    [...state.storage.sql.exec<{ json: string }>("SELECT json FROM batches")].map(
      (row) => JSON.parse(row.json) as { workstream: string; state: string },
    ),
  )

test("a reply held across a restart is delivered to the agent that asks again", async () => {
  await hub().create({ id: "restart", title: "Restart" }, "ses_a")
  await hub().reply("restart", reply("kept"))
  await evictDurableObject(hub())
  await pastTheHold()
  await runDurableObjectAlarm(hub())
  expect((await batches()).filter((b) => b.workstream === "restart")).toMatchObject([
    { state: "undelivered" },
  ])
  // A subscriber that arrives later is told, from storage alone.
  await evictDurableObject(hub())
  const read = await runInDurableObject(hub(), async (object) => {
    const service = (object as unknown as Internals).hub
    await service.listen("sub-1", "restart", "ses_a")
    return service.answersAfter("restart", "ses_a", "0")
  })
  expect(read.events.map((e) => e.data.batch)).toEqual([1])
})

test("a repeated send and a repeated alarm deliver once", async () => {
  await hub().create({ id: "twice", title: "Twice" }, null)
  await runInDurableObject(hub(), (object) =>
    (object as unknown as Internals).hub.listen("sub-2", "twice", ""),
  )
  const first = await hub().reply("twice", reply("once", ULID))
  const again = await hub().reply("twice", reply("once", ULID))
  expect(again).toEqual(first)
  expect(await hub().reply("twice", reply("other", ULID))).toMatchObject({ status: 409 })
  await pastTheHold()
  await runDurableObjectAlarm(hub())
  await runInDurableObject(hub(), (object) => (object as unknown as Internals).alarm())

  const read = () =>
    runInDurableObject(hub(), (object) =>
      (object as unknown as Internals).hub.answersAfter("twice", "", "0"),
    )
  const [one, two] = [await read(), await read()]
  expect(one.events.map((e) => e.eventId)).toEqual(["twice:1"])
  expect(two.events).toEqual(one.events)
})

test("a reply moved to another subscriber is announced past its cursor", async () => {
  await hub().create({ id: "moved", title: "Moved" }, "ses_a")
  await runInDurableObject(hub(), async (object) => {
    const service = (object as unknown as Internals).hub
    await service.listen("sub-a", "moved", "ses_a")
    await service.listen("sub-b", "moved", "ses_b")
  })
  await hub().reply("moved", reply("kept"))
  await pastTheHold()
  const [before, after] = await runInDurableObject(hub(), async (object) => {
    const service = (object as unknown as Internals).hub
    const seen = await service.answersAfter("moved", "ses_b", "0")
    await service.unlisten("sub-a")
    return [seen, await service.answersAfter("moved", "ses_b", seen.cursor)]
  })
  expect(before.events).toEqual([])
  expect(after.events.map((e) => e.data.count)).toEqual([1])
})

type Internals = {
  hub: import("@status-hub/rules").AnswersService
  alarm(): Promise<void>
}
