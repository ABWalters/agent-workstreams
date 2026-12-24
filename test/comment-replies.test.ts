import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { commentPlace, createDraftStore } from "@threadwrangler/core"
import { tempHub } from "./support.ts"

let t: ReturnType<typeof tempHub>
let ws = ""
beforeEach(() => {
  t = tempHub()
  ws = t.hub.create({ title: "Search", owner: "ses_example" }).id
  t.hub.putBlock(ws, "plan", "The index is rebuilt each night.")
})
afterEach(() => t.cleanup())

const comments = () => t.hub.view(ws).blocks[0]?.comments ?? []
const comment = (text: string, replyTo?: string) =>
  t.hub.submitBatch(ws, [{ kind: "comment", block: "plan", text, ...(replyTo ? { replyTo } : {}) }])

describe("comments", () => {
  test("the agent answers inside a comment and the user replies to it", () => {
    comment("Which time zone?")
    const [first] = comments()
    t.hub.replyToComment(ws, first?.id ?? "", "UTC.")
    const batch = comment("Make it local.", first?.id)
    expect(batch.prompt).toContain(`Reply to comment ${first?.id} on block "plan": Make it local.`)
    expect(comments()).toHaveLength(1)
    expect(comments()[0]?.replies?.map((r) => [r.by, r.text])).toEqual([
      ["agent", "UTC."],
      ["user", "Make it local."],
    ])
  })

  test("a reply must name a comment on its block", () => {
    expect(() => comment("Hello", "nope")).toThrow()
    expect(() => t.hub.replyToComment(ws, "nope", "Hi")).toThrow()
  })

  test("the user resolves and reopens a comment, and a new reply of theirs opens it", () => {
    comment("Which time zone?")
    const id = comments()[0]?.id ?? ""
    t.hub.setCommentResolved(ws, id, true)
    expect(comments()[0]?.status).toBe("resolved")
    t.hub.setCommentResolved(ws, id, false)
    expect(comments()[0]?.status).toBe("current")
    t.hub.setCommentResolved(ws, id, true)
    t.hub.replyToComment(ws, id, "Done.")
    expect(comments()[0]?.status).toBe("resolved")
    comment("Not quite.", id)
    expect(comments()[0]?.status).toBe("current")
  })

  test("a pending reply keeps its comment through edit and send", () => {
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
    expect(drafts.take().comments?.[0]).toMatchObject({ replyTo: "t1", text: "Yes, please" })
  })
})

describe("an archived block", () => {
  test("keeps each comment whole", () => {
    comment("Which time zone?")
    const id = comments()[0]?.id ?? ""
    t.hub.replyToComment(ws, id, "UTC.")
    comment("Thanks.", id)
    t.hub.removeBlock(ws, "plan")
    const [archive] = t.hub.view(ws).archives
    const kept = t.hub.archiveView(ws, archive?.id ?? "").blocks[0]?.comments ?? []
    expect(kept).toHaveLength(1)
    expect(kept[0]?.replies?.map((r) => r.text)).toEqual(["UTC.", "Thanks."])
  })
})

test("a pending comment on a changed block shows under the block, a reply with its comment", () => {
  const blocks = [
    {
      id: "plan",
      changed: "2026-01-02",
      comments: [{ id: "t1", anchor: "part:item:1", status: "current" }],
    },
  ]
  const draft = { block: "plan", anchor: "part:item:2", at: "2026-01-01" }
  expect(commentPlace(draft, blocks)).toEqual({ block: "plan", anchor: undefined })
  expect(commentPlace({ ...draft, replyTo: "t1" }, blocks).anchor).toBe("part:item:1")
  expect(commentPlace({ ...draft, at: "2026-01-03" }, blocks).anchor).toBe("part:item:2")
})
