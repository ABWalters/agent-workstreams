// WorkInProgress: it never needs the user, keeps its clock, may stop, and is replaced by a result.
import { afterEach, expect, test } from "bun:test"
import { createStart } from "@status-hub/core"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { tempHub } from "./support.ts"

const work = (line: string, extra = "") =>
  `<WorkInProgress title="Comparing quotes"${extra}>\n${line}\n</WorkInProgress>`

let cleanup = () => {}
afterEach(() => cleanup())

function setup(status: "online" | "gone" = "online") {
  const t = tempHub()
  cleanup = t.cleanup
  let now = Date.parse("2026-12-23T10:00:00Z")
  const hub = new Hub(new Store(t.root), t.wake, {
    now: () => new Date(now),
    probe: async () => ({ title: "", directory: "", status }),
  })
  const ws = hub.create({ title: "Open day", owner: "ses_a" }).id
  return { hub, ws, later: (min: number) => (now += min * 60_000) }
}

test("running work never needs the user and rewording keeps its start", () => {
  const { hub, ws, later } = setup()
  hub.putBlock(ws, "w", work("Two are in."))
  const started = hub.view(ws).blocks[0]?.work?.started
  later(5)
  hub.putBlock(ws, "w", work("Three are in."))
  expect(hub.view(ws).blocks[0]?.work?.started).toBe(started as string)
  hub.putBlocks(ws, [{ id: "w", mdx: work("Four are in.") }], true)
  expect(hub.view(ws).blocks[0]?.work?.started).toBe(started as string)
  expect(hub.list()[0]?.needsYou).toBe(0)
  expect(hub.view(ws).stopped).toBeNull()
})

test("it may have stopped after the quiet limit, or later for a longer expect", async () => {
  const { hub, ws, later } = setup()
  hub.putBlock(ws, "w", work("Reading.", ' expect="2 h"'))
  later(60)
  expect(hub.view(ws).stopped).toBeNull()
  later(61)
  expect(hub.view(ws).stopped?.why).toBe("quiet")
  expect((await hub.nudge(ws)).state).toBe("delivered")
})

test("it may have stopped at once when its session is gone", async () => {
  const { hub, ws } = setup("gone")
  hub.putBlock(ws, "w", work("Reading."))
  await hub.checkSession(ws)
  expect(hub.view(ws).stopped?.why).toBe("ended")
})

test("the result replaces it, and nothing finishes while work is left", () => {
  const { hub, ws } = setup()
  hub.markRead(ws, { action: "open" })
  hub.putBlock(ws, "w", work("Reading."))
  expect(hub.view(ws).changes.entries).toEqual([])
  expect(() => hub.finish(ws)).toThrow(/work in progress/)
  hub.putBlock(ws, "w", "Northfield is cheapest.")
  expect(hub.view(ws).changes.entries[0]?.kind).toBe("updated")
  expect(hub.finish(ws).state).toBe("finished")
})

test("a page holds only a few, each a whole block with a sane expect", () => {
  const { hub, ws } = setup()
  for (let i = 0; i < 5; i++) hub.putBlock(ws, `w${i}`, work("Reading."))
  expect(() => hub.putBlock(ws, "w5", work("Reading."))).toThrow(/limit is 5/)
  expect(() => hub.putBlock(ws, "w0", `Intro\n\n${work("x")}`)).toThrow(/whole block/)
  expect(() => hub.putBlock(ws, "w0", work("x", ' expect="soon"'))).toThrow(/expect=/)
})

test("a reset that installs the result still reads as an update, and inline is refused", () => {
  const { hub, ws } = setup()
  hub.markRead(ws, { action: "open" })
  hub.putBlock(ws, "w", work("Reading."))
  hub.putBlocks(ws, [{ id: "w", mdx: "Done: Northfield." }], true)
  expect(hub.view(ws).changes.entries[0]?.kind).toBe("updated")
  const inline = '<WorkInProgress title="Reading">Files.</WorkInProgress>'
  expect(() => hub.putBlock(ws, "x", inline)).toThrow(/whole block/)
})

test("handing over writes the running work into the start request", () => {
  const kept = new Map<string, string>()
  const start = createStart({
    storage: { get: (k) => kept.get(k) ?? null, set: (k, v) => void kept.set(k, v) },
    transport: {} as never,
  })
  start.handOver({ id: "open-day", title: "Open day" }, ["Comparing quotes"])
  expect(start.getSnapshot().draft.text).toContain("workstream open-day")
  expect(start.getSnapshot().draft.text).toContain("- Comparing quotes")
})
