// A reply that was delivered and that no agent has read in 5 minutes is shown, and can be resent.
import { afterEach, expect, test } from "bun:test"
import { sentPhase, sentSummary } from "@threadwrangler/contract"
import { sentLine } from "@threadwrangler/core"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const MINUTE = 60_000
const reply = [{ kind: "reply" as const, text: "go" }]

async function sent(options: { listen: boolean }) {
  const fixture = tempHub()
  cleanup = fixture.cleanup
  let now = Date.parse("2026-12-25T10:00:00Z")
  const hub = new Hub(new Store(fixture.root), fixture.wake, {
    holdMs: 0,
    now: () => new Date(now),
  })
  hub.create({ id: "late", title: "Late", owner: "ses_owner" })
  if (options.listen) await hub.listen("sub_1", "late", "ses_owner")
  const batch = hub.submitBatch("late", reply)
  now += 1000
  await hub.runDue()
  const later = (minutes: number) => {
    now += minutes * MINUTE
  }
  return { hub, batch, later, view: () => hub.view("late") }
}

test("a delivered reply counts as unread after 5 minutes, on the page and on Home", async () => {
  const { later, view } = await sent({ listen: true })
  later(4)
  expect(sentPhase(view().sends)).toBe("waiting")
  expect(view().sends[0]?.unreadIn).toBeLessThan(2 * MINUTE)
  expect(view().undelivered).toEqual([])

  later(2)
  expect(sentPhase(view().sends)).toBe("failed")
  expect(view().undelivered).toHaveLength(1)
  const summary = sentSummary(view().sends)
  expect(summary && sentLine(summary, Date.now())).toBe("Not read · 1 item kept")
})

test("reading it, or writing to the thread, ends that", async () => {
  const { hub, later, view } = await sent({ listen: true })
  later(6)
  hub.responses({ thread: "late", pickup: true })
  expect(sentPhase(view().sends)).toBe("waiting")
  expect(view().undelivered).toEqual([])
})

test("trying again sends it afresh under a new batch number, once", async () => {
  const { hub, batch, later, view } = await sent({ listen: true })
  later(6)
  hub.retry(batch.id)
  await new Promise((done) => setTimeout(done, 10))
  const read = await hub.answersAfter("late", "ses_owner", String(batch.seq))
  expect(read.events.map((e) => e.data.batch)).toContain(batch.seq + 1)
  expect(view().undelivered).toEqual([])
})

test("a reply that woke its session is not called unread", async () => {
  const { later, view } = await sent({ listen: false })
  later(60)
  expect(sentPhase(view().sends)).toBe("waiting")
})
