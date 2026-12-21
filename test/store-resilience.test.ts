import { describe, expect, test } from "bun:test"
import { appendFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen, tempHub, type Woken } from "./support.ts"

// A damaged file must not stop the hub. A torn line, one broken workstream or one broken batch is
// skipped, and a crash between a batch's record and its events is repaired on the next start.
const ASK = `<Ask question="Which?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

describe("damaged files do not stop the hub", () => {
  test("a torn last line in events.jsonl is skipped; the next write still reads back", () => {
    const fixture = tempHub()
    const { hub, root } = fixture
    hub.create({ title: "Torn", owner: null })
    hub.notify("torn", "first note")
    appendFileSync(join(root, "torn", "events.jsonl"), `{"type":"notification","id":"x`)

    expect(hub.list().map((e) => e.workstream.id)).toEqual(["torn"])
    expect(hub.view("torn").notes.map((n) => n.text)).toEqual(["first note"])

    hub.notify("torn", "after the crash")
    expect(hub.view("torn").notes.map((n) => n.text)).toEqual(["after the crash", "first note"])
    fixture.cleanup()
  })

  test("a workstream whose page cannot be read is left out of Home and of startup", async () => {
    const fixture = tempHub()
    const { hub, root, woken } = fixture
    hub.create({ title: "Good", owner: "ses_owner" })
    hub.putBlock("good", "decide", ASK)
    submitSeen(hub, "good", [{ kind: "answer", block: "decide", choice: ["a"] }])
    hub.create({ title: "Broken", owner: null })
    writeFileSync(join(root, "broken", "page.json"), "{not json")

    expect(hub.list().map((e) => e.workstream.id)).toEqual(["good"])
    expect((await hub.home()).home.map((e) => e.workstream.id)).toEqual(["good"])
    expect(new Store(root).listIds()).toEqual(["good"])

    // A restart: the held batch of the good workstream is still sent.
    const restarted = new Hub(new Store(root), fixture.wake, { holdMs: 60_000 })
    await restarted.flushHeld()
    expect(woken.some((w: Woken) => w.text.includes('Answer to "Which?"'))).toBe(true)
    fixture.cleanup()
  })

  test("a corrupt batch file is skipped and the others still show", () => {
    const fixture = tempHub()
    const { hub, root } = fixture
    hub.create({ title: "Batches", owner: null })
    hub.putBlock("batches", "decide", ASK)
    submitSeen(hub, "batches", [{ kind: "answer", block: "decide", choice: ["a"] }])
    writeFileSync(join(root, "batches", "batches", "broken.json"), "{")
    expect(hub.view("batches").blocks[0]?.answered).toBe(true)
    fixture.cleanup()
  })
})

describe("a batch survives a crash between its record and its events", () => {
  test("if the events were never written, the next start writes them and wakes the session", async () => {
    const fixture = tempHub()
    const { hub, root } = fixture
    hub.create({ title: "Crash", owner: "ses_owner" })
    hub.putBlock("crash", "decide", ASK)
    const batch = submitSeen(hub, "crash", [{ kind: "answer", block: "decide", choice: ["a"] }])

    // Simulate the crash: the batch record is on disk, its events are not.
    const eventsPath = join(root, "crash", "events.jsonl")
    const kept = new Store(root)
      .readEvents("crash")
      .filter((e) => !(e.type === "response" && e.batch === batch.id))
    writeFileSync(eventsPath, kept.map((e) => `${JSON.stringify(e)}\n`).join(""))
    expect(hub.view("crash").blocks[0]?.answered).toBe(false)

    const woken: Woken[] = []
    const restarted = new Hub(
      new Store(root),
      async (session, text) => {
        woken.push({ session, text })
        return { delivered: true }
      },
      { holdMs: 60_000 },
    )
    await restarted.flushHeld()
    expect(restarted.view("crash").blocks[0]?.answered).toBe(true)
    expect(woken.map((w) => w.text).join("\n")).toContain('Answer to "Which?"')
    fixture.cleanup()
  })

  test("an undone batch stays undone even if the crash came before its events were removed", () => {
    const fixture = tempHub()
    const { hub, root } = fixture
    hub.create({ title: "Undo", owner: null })
    hub.putBlock("undo", "decide", ASK)
    const batch = submitSeen(hub, "undo", [{ kind: "answer", block: "decide", choice: ["a"] }])
    hub.undoBatch(batch.id)
    expect(hub.view("undo").blocks[0]?.answered).toBe(false)

    // The undo wrote the batch as undone; put its events back, as if the removal never happened.
    const response = batch.responses[0]
    if (!response) throw new Error("the batch has no response")
    appendFileSync(join(root, "undo", "events.jsonl"), `${JSON.stringify(response)}\n`)
    expect(hub.view("undo").blocks[0]?.answered).toBe(true)

    // The restart repairs it: the undone batch's events are removed again.
    const restarted = new Hub(new Store(root), fixture.wake, { holdMs: 60_000 })
    return restarted.flushHeld().then(() => {
      expect(restarted.view("undo").blocks[0]?.answered).toBe(false)
      fixture.cleanup()
    })
  })

  test("writes leave no temp files behind", () => {
    const fixture = tempHub()
    const { hub, root } = fixture
    hub.create({ title: "Temp", owner: null })
    hub.putBlock("temp", "decide", ASK)
    submitSeen(hub, "temp", [{ kind: "answer", block: "decide", choice: ["a"] }])
    const names = readdirSync(join(root, "temp"), { recursive: true }).map(String)
    expect(names.filter((n) => n.endsWith(".tmp"))).toEqual([])
    fixture.cleanup()
  })
})
