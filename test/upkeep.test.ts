import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import type { BatchItem } from "@status-hub/contract"
import { Hub } from "../src/hub/hub.ts"
import { REMINDER_CHARS, reminderText, UNUPDATED_MINUTES } from "../src/hub/upkeep.ts"
import { Store } from "../src/store/store.ts"
import { sentLines } from "../src/ui/sent.ts"
import { submitSeen, tempHub } from "./support.ts"

const OPTIONS = `<Option id="a">Keep it</Option>\n  <Option id="b">Drop it</Option>`
const ASK = `Some context.

<Ask question="Keep the &quot;old&quot; path?">
  <Option id="a">Keep it</Option>
  <Option id="b">Drop it</Option>
</Ask>`
const ask = (attrs: string) => `<Ask ${attrs}>\n  ${OPTIONS}\n</Ask>`

let fixture: ReturnType<typeof tempHub>
beforeEach(() => {
  fixture = tempHub(undefined, 0)
  fixture.hub.create({ title: "Page", owner: "ses_owner" })
})
afterEach(() => fixture.cleanup())

async function send(items: BatchItem[]) {
  submitSeen(fixture.hub, "page", items)
  await new Promise((done) => setTimeout(done, 5))
}
const read = () => fixture.hub.responses({ workstream: "page" }).responses
const source = (id = "q") => fixture.hub.getPage("page").blocks.find((b) => b.id === id)?.mdx ?? ""
const answer = (more: Partial<BatchItem> = {}) =>
  ({ kind: "answer", block: "q", choice: ["a"], ...more }) as BatchItem

describe("settling answered questions", () => {
  test("a clear answer becomes a Decision once read, and the history stays", async () => {
    fixture.hub.putBlock("page", "q", ASK)
    await send([answer()])
    fixture.hub.responses({ workstream: "page", pickup: false })
    expect(source()).toContain("<Ask")

    expect(read()).toHaveLength(1)
    expect(source()).toStartWith("Some context.")
    expect(source()).toContain('<Decision question="Keep the &quot;old&quot; path?" by="you"')
    expect(source()).toContain(">Keep it</Decision>")
    expect(source()).not.toContain("<Ask")
    expect(read()).toHaveLength(1)

    const view = fixture.hub.view("page")
    expect(view.blocks[0]?.interactive).toBeNull()
    const archived = fixture.hub.archiveView("page", view.archives[0]?.id ?? "")
    expect(archived.blocks[0]?.block.interactive?.type).toBe("ask")
    expect(sentLines(view.sends[0]?.items ?? [], view.blocks)[0]?.text).toBe(
      'Keep the "old" path? → Keep it',
    )
    // Settling is not the agent's write: the send is still not followed up.
    expect(view.sends[0]?.ackedAt).toBeNull()
  })

  test("an answer still in its Undo window settles nothing", async () => {
    const group = `<Asks>\n${ask('id="one" question="One?"')}\n${ask('id="two" question="Two?"')}\n</Asks>`
    fixture.hub.putBlock("page", "q", group)
    await send([answer({ question: "one" })])
    const holding = new Hub(new Store(fixture.root), fixture.wake, { holdMs: 60_000 })
    const held = submitSeen(holding, "page", [answer({ question: "two" })])
    expect(holding.responses({ workstream: "page" }).responses).toHaveLength(1)
    expect(source()).toContain("<Asks")
    holding.undoBatch(held.id)
    expect(source()).toContain("<Asks")
  })

  test("a settled answer is read only if the question was read as it was", async () => {
    const unread = () => fixture.hub.view("page").changes.entries.filter((e) => !e.read)
    fixture.hub.putBlock("page", "q", ASK)
    fixture.hub.markRead("page", { action: "open" })
    await send([answer()])
    read()
    expect(source()).toContain("<Decision")
    expect(unread()).toEqual([])

    // The agent rewrites a block the user had read, and they answer without reading it again.
    fixture.hub.putBlock("page", "r", ASK)
    fixture.hub.markRead("page", { action: "all" })
    fixture.hub.putBlock("page", "r", ASK.replace("Some context.", "Other context."))
    await send([answer({ block: "r" })])
    read()
    expect(source("r")).toContain("<Decision")
    expect(unread().map((e) => `${e.id}:${e.kind}`)).toEqual(["r:updated"])
  })

  test("typed text, a comment or a reply leaves the question for the agent", async () => {
    for (const extra of [
      [answer({ text: "what does this mean?" })],
      [answer(), { kind: "comment", block: "q", text: "why?" }],
      [answer(), { kind: "reply", text: "I do not understand" }],
    ] as BatchItem[][]) {
      fixture.hub.putBlocks("page", [{ id: "q", mdx: ask('question="Which?"') }], true)
      await send(extra)
      read()
      expect(source()).toContain("<Ask")
    }
  })

  test("multi-select lists every label, and markup in a label stays text", async () => {
    const mdx = `<Ask question="Which?" multi>\n  <Option id="a">A \\{x\\} &lt;b&gt;</Option>\n  <Option id="b">B | c</Option>\n</Ask>`
    fixture.hub.putBlock("page", "q", mdx)
    await send([answer({ choice: ["a", "b"] })])
    read()
    expect(fixture.hub.view("page").blocks[0]?.kind).toBe("Decision")
    expect(source()).toContain("A \\{x\\} \\<b\\>, B \\| c")
  })

  test("a group settles only when every question is clearly answered", async () => {
    const one = ask('id="one" question="One?"')
    const two = ask('id="two" question="Two?"')
    fixture.hub.putBlock("page", "q", `<Asks title="Both">\n${one}\n${two}\n</Asks>`)
    await send([answer({ question: "one" })])
    read()
    expect(source()).toContain("<Asks")
    await send([answer({ question: "two", choice: ["b"] })])
    read()
    expect(source()).toStartWith("<Decisions>")
    expect(source()).toContain('question="One?"')
    expect(source()).toContain(">Drop it</Decision>")
  })

  test("a done action becomes a Decision", async () => {
    fixture.hub.putBlock("page", "q", '<ActionRequired label="Rotate the key">Do.</ActionRequired>')
    await send([{ kind: "done", block: "q" }])
    read()
    expect(source()).toContain('<Decision question="Rotate the key"')
    expect(source()).toContain(">Done</Decision>")
  })
})

describe("setting waiting", () => {
  test("is refused without an open question or action, and says what to add", () => {
    expect(() => fixture.hub.setState("page", "waiting")).toThrow("Add an Ask")
    fixture.hub.putBlock("page", "q", ASK)
    expect(fixture.hub.setState("page", "waiting").state).toBe("waiting")
  })
})

describe("the upkeep reminder", () => {
  // A hub over the same files whose clock the test moves.
  let clock = 0
  const later = () =>
    new Hub(new Store(fixture.root), fixture.wake, { now: () => new Date(Date.now() + clock) })
  const MINUTE = 60_000

  test("names an answered page left alone, once, to the session that owns it", async () => {
    fixture.hub.putBlock("page", "q", ASK)
    await send([answer()])
    read()
    const hub = later()
    clock = 0
    expect(hub.upkeepReminder("ses_owner")).toBe("")
    clock = (UNUPDATED_MINUTES + 1) * MINUTE
    expect(hub.upkeepReminder("ses_other")).toBe("")
    expect(hub.upkeepReminder("ses_owner")).toContain("- page (11 min)")
    expect(hub.upkeepReminder("ses_owner")).toBe("")
  })

  test("goes to the holder while it holds the page, and stops after a write", async () => {
    fixture.hub.putBlock("page", "q", ASK)
    await send([answer()])
    read()
    const hub = later()
    clock = 20 * MINUTE
    hub.renewLease("page", "ses_sub")
    expect(hub.upkeepReminder("ses_owner")).toBe("")
    expect(hub.upkeepReminder("ses_sub")).toContain("page")
    hub.notify("page", "Done that")
    expect(hub.upkeepReminder("ses_new")).toBe("")
    expect(later().upkeepReminder("ses_owner")).toBe("")
  })

  test("is capped at three lines and the character limit, longest waiting first", () => {
    const now = Date.parse("2026-01-02T00:00:00Z")
    const page = (n: number, id = `page-${n}`) => ({
      id,
      since: new Date(now - n * 60 * MINUTE).toISOString(),
    })
    const many = reminderText(
      [1, 5, 3, 2, 4].map((n) => page(n)),
      now,
    )
    expect(many.split("\n").slice(1)).toEqual([
      "- page-5 (5 h)",
      "- page-4 (4 h)",
      "- page-3 (3 h)",
      "+2 more",
    ])
    const long = reminderText(
      [1, 2, 3, 4].map((n) => page(n, `${"x".repeat(180)}-${n}`)),
      now,
    )
    expect(long.length).toBeLessThanOrEqual(REMINDER_CHARS)
    expect(long).toEndWith("+3 more")
  })
})
