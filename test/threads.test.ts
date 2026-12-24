import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { commentPlace, createDraftStore } from "@status-hub/core"
import { tempHub } from "./support.ts"

let t: ReturnType<typeof tempHub>
let ws = ""
beforeEach(() => {
  t = tempHub()
  ws = t.hub.create({ title: "Search", owner: "ses_example" }).id
  t.hub.putBlock(ws, "plan", "The index is rebuilt each night.")
})
afterEach(() => t.cleanup())

const threads = () => t.hub.view(ws).blocks[0]?.threads ?? []
const comment = (text: string, thread?: string) =>
  t.hub.submitBatch(ws, [{ kind: "comment", block: "plan", text, ...(thread ? { thread } : {}) }])

describe("comment threads", () => {
  test("the agent answers inside a thread and the user replies to it", () => {
    comment("Which time zone?")
    const [first] = threads()
    t.hub.replyToThread(ws, first?.id ?? "", "UTC.")
    const batch = comment("Make it local.", first?.id)
    expect(batch.prompt).toContain(`Reply in thread ${first?.id} on block "plan": Make it local.`)
    expect(threads()).toHaveLength(1)
    expect(threads()[0]?.replies?.map((r) => [r.by, r.text])).toEqual([
      ["agent", "UTC."],
      ["user", "Make it local."],
    ])
  })

  test("a reply must name a thread on its block", () => {
    expect(() => comment("Hello", "nope")).toThrow()
    expect(() => t.hub.replyToThread(ws, "nope", "Hi")).toThrow()
  })

  test("the user resolves and reopens a thread, and a new reply of theirs opens it", () => {
    comment("Which time zone?")
    const id = threads()[0]?.id ?? ""
    t.hub.setThreadResolved(ws, id, true)
    expect(threads()[0]?.status).toBe("resolved")
    t.hub.setThreadResolved(ws, id, false)
    expect(threads()[0]?.status).toBe("current")
    t.hub.setThreadResolved(ws, id, true)
    t.hub.replyToThread(ws, id, "Done.")
    expect(threads()[0]?.status).toBe("resolved")
    comment("Not quite.", id)
    expect(threads()[0]?.status).toBe("current")
  })

  test("a pending reply keeps its thread through edit and send", () => {
    const kept = new Map<string, string>()
    const drafts = createDraftStore("w", {
      get: (k) => kept.get(k) ?? null,
      set: (k, v) => void kept.set(k, v),
    })
    drafts.startCompose("plan", undefined, undefined, "t1")
    drafts.setComposeText("Yes")
    drafts.addComment()
    drafts.startEdit(drafts.getSnapshot().comments[0]?.id ?? "")
    drafts.setComposeText("Yes, please")
    drafts.addComment()
    expect(drafts.take().comments?.[0]).toMatchObject({ thread: "t1", text: "Yes, please" })
  })
})

describe("an archived block", () => {
  test("keeps each thread whole", () => {
    comment("Which time zone?")
    const id = threads()[0]?.id ?? ""
    t.hub.replyToThread(ws, id, "UTC.")
    comment("Thanks.", id)
    t.hub.removeBlock(ws, "plan")
    const [archive] = t.hub.view(ws).archives
    const kept = t.hub.archiveView(ws, archive?.id ?? "").blocks[0]?.comments ?? []
    expect(kept).toHaveLength(1)
    expect(kept[0]?.replies?.map((r) => r.text)).toEqual(["UTC.", "Thanks."])
  })
})

test("a pending comment on a changed block shows under the block, a reply with its thread", () => {
  const blocks = [
    {
      id: "plan",
      changed: "2026-01-02",
      threads: [{ id: "t1", anchor: "part:item:1", status: "current" }],
    },
  ]
  const draft = { block: "plan", anchor: "part:item:2", at: "2026-01-01" }
  expect(commentPlace(draft, blocks)).toEqual({ block: "plan", anchor: undefined })
  expect(commentPlace({ ...draft, thread: "t1" }, blocks).anchor).toBe("part:item:1")
  expect(commentPlace({ ...draft, at: "2026-01-03" }, blocks).anchor).toBe("part:item:2")
})
