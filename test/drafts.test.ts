import { describe, expect, test } from "bun:test"
import { createDrafts, sendLabel } from "../src/ui/drafts.ts"

// A Storage stand-in: what a reload would find in localStorage.
function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
  } as Storage
}

describe("drafts", () => {
  test("every draft survives a reload, as one ordered batch", () => {
    const storage = memoryStorage()
    const first = createDrafts("ws", storage)
    first.pick("ask-1", "a", false)
    first.pick("ask-2", "x", true)
    first.pick("ask-2", "y", true)
    first.setDone("step", true)
    first.startCompose("step", "Open the page")
    first.setComposeText("Use the tokens")
    first.addComment()
    first.setReply("thanks")

    const reloaded = createDrafts("ws", storage)
    expect(reloaded.items()).toEqual(first.items())
    expect(reloaded.items().map((i) => i.kind)).toEqual([
      "answer",
      "answer",
      "done",
      "comment",
      "reply",
    ])
    expect(reloaded.counts()).toEqual({
      answers: 2,
      done: 1,
      left: 0,
      comments: 1,
      approvals: 0,
      rejections: 0,
      skips: 0,
      marked: 0,
      reply: true,
    })
  })

  test("a single-choice Ask keeps only its newest pick", () => {
    const drafts = createDrafts("ws", memoryStorage())
    drafts.pick("ask", "a", false)
    drafts.pick("ask", "b", false)
    expect(drafts.items()).toEqual([{ kind: "answer", block: "ask", choice: ["b"] }])
  })

  test("the send label says what the one Send carries", () => {
    expect(
      sendLabel({
        answers: 3,
        done: 0,
        left: 0,
        comments: 2,
        approvals: 0,
        rejections: 0,
        skips: 0,
        marked: 0,
        reply: false,
      }),
    ).toBe("Send 3 answers + 2 comments")
    expect(
      sendLabel({
        answers: 0,
        done: 0,
        left: 0,
        comments: 0,
        approvals: 0,
        rejections: 0,
        skips: 0,
        marked: 0,
        reply: true,
      }),
    ).toBe("Send reply")
  })
})

describe("Home answers", () => {
  test("an answer chosen on Home is a draft in its workstream's store only", () => {
    const storage = memoryStorage()
    createDrafts("alpha", storage).pick("decide", "a", false)

    expect(createDrafts("alpha", storage).items()).toEqual([
      { kind: "answer", block: "decide", choice: ["a"] },
    ])
    expect(createDrafts("beta", storage).items()).toEqual([])
  })
})

describe("drafts on removed blocks", () => {
  test("the pending count ignores drafts on blocks no longer on the page", () => {
    const drafts = createDrafts("ws-gone", memoryStorage())
    drafts.startCompose("t", "Palette")
    drafts.setComposeText("Give me four")
    drafts.addComment()
    drafts.pick("decide", "a", false)
    drafts.setDone("step", true)
    drafts.startCompose("keep")
    drafts.setComposeText("Still relevant")
    drafts.addComment()

    expect(drafts.dropOrphans(["keep", "decide"])).toBe(2)

    expect(drafts.counts()).toEqual({
      answers: 1,
      done: 0,
      left: 0,
      comments: 1,
      approvals: 0,
      rejections: 0,
      skips: 0,
      marked: 0,
      reply: false,
    })
    expect(drafts.items().map((i) => ("block" in i ? i.block : i.kind))).toEqual(["decide", "keep"])
  })

  test("a page with nothing removed drops nothing", () => {
    const drafts = createDrafts("ws-same", memoryStorage())
    drafts.pick("decide", "a", false)
    expect(drafts.dropOrphans(["decide"])).toBe(0)
    expect(drafts.counts().answers).toBe(1)
  })

  test("a draft made on an Ask version the page no longer shows is dropped", () => {
    const drafts = createDrafts("ws-stale", memoryStorage())
    drafts.pick("decide", "a", false, undefined, "v1")
    const view = (fingerprint: string) =>
      [{ id: "decide", fingerprint }] as unknown as Parameters<typeof drafts.dropStale>[0]
    expect(drafts.dropStale(view("v1"))).toBe(0)
    expect(drafts.dropStale(view("v2"))).toBe(1)
    expect(drafts.counts().answers).toBe(0)
  })

  test("a draft from an older viewer takes the version on screen and is kept", () => {
    const drafts = createDrafts("ws-unrecorded", memoryStorage())
    drafts.pick("decide", "a", false)
    const view = [{ id: "decide", fingerprint: "v1" }] as never
    expect(drafts.dropStale(view)).toBe(0)
    expect(drafts.state().answers.decide?.choice).toEqual(["a"])
    expect(drafts.state().seen.decide).toBe("v1")
    expect(drafts.dropStale([{ id: "decide", fingerprint: "v2" }] as never)).toBe(1)
  })
})

describe("pictures in drafts", () => {
  test("a reply, a comment and a typed answer keep their pictures through a reload and into the batch", () => {
    const storage = memoryStorage()
    const first = createDrafts("ws", storage)
    first.setReplyImages(["aaaaaaaaaaaa.jpg"])
    first.startCompose("intro")
    first.setComposeImages(["bbbbbbbbbbbb.jpg"])
    first.addComment()
    first.setAnswerImages("ask-1", ["cccccccccccc.jpg"])

    const again = createDrafts("ws", storage)
    expect(again.counts()).toMatchObject({
      answers: 1,
      comments: 1,
      approvals: 0,
      rejections: 0,
      skips: 0,
      marked: 0,
      reply: true,
    })
    expect(again.items()).toEqual([
      { kind: "answer", block: "ask-1", choice: [], images: ["cccccccccccc.jpg"] },
      { kind: "comment", block: "intro", images: ["bbbbbbbbbbbb.jpg"] },
      { kind: "reply", images: ["aaaaaaaaaaaa.jpg"] },
    ])
  })

  test("choosing an option drops the typed answer's pictures with its text", () => {
    const drafts = createDrafts("ws", memoryStorage())
    drafts.setAnswerImages("ask-1", ["cccccccccccc.jpg"])
    drafts.pick("ask-1", "a", false)
    expect(drafts.answerFor("ask-1")?.images).toBeUndefined()
  })
})
