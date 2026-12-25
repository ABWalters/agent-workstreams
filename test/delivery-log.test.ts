// The delivery log: every step of a send is in it, and nothing anyone wrote is.
import { afterEach, expect, spyOn, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { explain } from "../src/cli/explain.ts"
import { Hub } from "../src/hub/hub.ts"
import { deliveryLog, readDeliveries } from "../src/store/delivery-log.ts"
import { Store } from "../src/store/store.ts"
import { tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

// Stands for anything a log must not hold: page text, a reply, an email, a token.
const CANARY = "canary@example.com"
const reply = [{ kind: "reply" as const, text: `reply ${CANARY}` }]

function local(wake: { delivered: boolean; reason?: string }) {
  const fixture = tempHub()
  cleanup = fixture.cleanup
  const log = deliveryLog(fixture.root)
  const hub = new Hub(new Store(fixture.root), async () => wake, { holdMs: 0, log })
  hub.create({ id: "log", title: "Log", owner: "ses_owner" })
  hub.putBlocks("log", [{ id: "note", mdx: `Page ${CANARY}` }])
  const file = () => readFileSync(join(fixture.root, "delivery.jsonl"), "utf8")
  const steps = () =>
    readDeliveries(fixture.root).map((l) => [l.event, l.route ?? l.reason ?? ""].join(" ").trim())
  return { hub, root: fixture.root, file, steps }
}

test("a send is logged from stored to answered, with ids and reasons only", async () => {
  const { hub, root, file, steps } = local({ delivered: false, reason: `refused ${CANARY}` })
  hub.submitBatch("log", reply)
  await hub.flushHeld()
  await hub.listen("sub_1", "log", "ses_owner")
  hub.responses({ thread: "log", pickup: true })
  hub.setState("log", "active", `done ${CANARY}`)
  await hub.unlisten("sub_1")

  expect(steps()).toEqual([
    "send_stored",
    "not_delivered wake_failed",
    "subscribed",
    "routed event",
    "read",
    "answered",
    "unsubscribed",
  ])
  expect(file()).not.toContain("canary")
  expect(explain("log", { env: { THREADWRANGLER_ROOT: root } })).toContain("not_delivered batch=")
})

test("a subscription lost before the agent read says so", async () => {
  const { hub, steps } = local({ delivered: false })
  await hub.listen("sub_1", "log", "ses_owner")
  hub.submitBatch("log", reply)
  await hub.flushHeld()
  await hub.listen("sub_1", "log", "ses_owner")
  await hub.unlisten("sub_1", "listener_lost")

  expect(steps()).toContain("listener_lost")
  expect(steps()).toContain("not_delivered listener_lost")
})

test("an error keeps its kind and place, not its message or a caller's odd id", () => {
  const { hub, file } = local({ delivered: true })
  const stderr = spyOn(console, "error").mockImplementation(() => {})
  hub.note(
    { event: "error", where: "test", thread: CANARY },
    new TypeError(`bad\n    at ${CANARY}:1:1\n`),
  )
  stderr.mockRestore()

  expect(file()).toContain('"error":"TypeError"')
  expect(file()).toContain('"thread":"?"')
  expect(file()).not.toContain("canary")
})
