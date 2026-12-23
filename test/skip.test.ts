import { afterEach, beforeEach, expect, test } from "bun:test"
import type { BatchItem } from "@status-hub/contract"
import { attentionItems, batchItems, createDraftStore } from "@status-hub/core"
import { sentLines } from "../src/ui/sent.ts"
import { submitSeen, tempHub } from "./support.ts"

const ask = (attrs: string) =>
  `<Ask ${attrs}>\n  <Option id="a">A</Option>\n  <Option id="b">B</Option>\n</Ask>`
const GROUP = `<Asks>\n${ask('id="one" question="One?"')}\n${ask('id="two" question="Two?"')}\n</Asks>`
const skip = (question: string) =>
  ({ kind: "answer", block: "q", question, choice: [], skipped: true }) as BatchItem

let fixture: ReturnType<typeof tempHub>
beforeEach(() => {
  fixture = tempHub(undefined, 0)
  fixture.hub.create({ title: "Page", owner: "ses_owner" })
  fixture.hub.putBlock("page", "q", GROUP)
})
afterEach(() => fixture.cleanup())

test("a skip is told to the agent, counts as handled and settles as Skipped", async () => {
  const batch = submitSeen(fixture.hub, "page", [
    skip("one"),
    { kind: "answer", block: "q", question: "two", choice: ["b"] },
  ])
  expect(batch.prompt).toContain('Skipped "One?"')
  await new Promise((done) => setTimeout(done, 5))

  const view = fixture.hub.view("page")
  expect(view.blocks[0]?.questions?.[0]).toMatchObject({ answered: true, skipped: true })
  expect((await fixture.hub.home()).home[0]?.needsYou).toBe(0)
  expect(sentLines(view.sends[0]?.items ?? [], view.blocks)[0]?.text).toBe("One? → Skipped")

  const [first, second] = fixture.hub.responses({ workstream: "page" }).responses
  expect(first).toMatchObject({ question: "one", skipped: true, choice: [] })
  expect(second?.skipped).toBeUndefined()
  expect(fixture.hub.getPage("page").blocks[0]?.mdx).toContain(">Skipped</Decision>")
})

test("a skip cannot carry an answer", () => {
  expect(() =>
    submitSeen(fixture.hub, "page", [{ ...skip("one"), choice: ["a"] } as BatchItem]),
  ).toThrow()
})

test("a drafted skip is sent, can be undone, and a pick replaces it", () => {
  const values = new Map<string, string>()
  const drafts = createDraftStore("page", {
    get: (k) => values.get(k) ?? null,
    set: (k, v) => void values.set(k, v),
  })
  const items = () => batchItems(drafts.getSnapshot())
  const open = () =>
    attentionItems({
      blocks: fixture.hub.view("page").blocks,
      drafts: drafts.getSnapshot(),
      undelivered: [],
    })
      .filter((i) => i.kind === "question")
      .map((i) => i.question)

  drafts.pick("q", "a", false, "one")
  drafts.toggleSkip("q", "one")
  expect(items()).toEqual([
    { kind: "answer", block: "q", question: "one", choice: [], skipped: true },
  ])
  expect(open()).toEqual(["two"])

  drafts.toggleSkip("q", "one")
  expect(items()).toEqual([])
  expect(open()).toEqual(["one", "two"])

  drafts.toggleSkip("q", "one")
  drafts.pick("q", "b", false, "one")
  expect(items()).toEqual([{ kind: "answer", block: "q", question: "one", choice: ["b"] }])
})
