// The app's one-row bar: short buttons, and the whole of it for a screen reader.
import { expect, test } from "bun:test"
import { composerExpanded, composerModel, replyBar } from "@threadwrangler/core"

const NONE = {
  answers: 0,
  done: 0,
  left: 0,
  comments: 0,
  approvals: 0,
  rejections: 0,
  skips: 0,
  marked: 0,
}

function bar(some: Partial<typeof NONE>, open = 0, typed = false) {
  const counts = { ...NONE, ...some }
  const model = composerModel({
    open,
    counts: { ...counts, reply: typed },
    finished: false,
    failed: false,
    sent: false,
    next: null,
    clear: false,
  })
  return replyBar({ model }, counts, { text: typed, pictures: 0 })
}

test("Send is one word and a count of all that goes, said in full", () => {
  const { primary, line } = bar({ answers: 3, comments: 2 })
  expect(primary).toMatchObject({
    word: "Send",
    count: 5,
    label: "Send 3 answers and 2 comments",
  })
  expect(line).toEqual({ words: "3 answers and 2 comments", comments: true })
})

test("once there is a message, Send is an arrow and the line says what goes along", () => {
  const { primary, line } = bar({ answers: 1 }, 0, true)
  expect(primary).toMatchObject({
    word: "",
    count: null,
    label: "Send your reply and 1 answer",
  })
  expect(line?.words).toBe("Goes with your 1 answer")
})

test("with a question left, the ready answers sit beside Next", () => {
  const { primary, also } = bar({ answers: 2 }, 1)
  expect(primary).toMatchObject({ word: "Next", label: "Next question" })
  expect(also).toMatchObject({ action: "send", count: 2, label: "Send 2 answers" })
})

test("the tools show only with focus, a draft, a recording or a problem", () => {
  const rest = { focused: false, drafted: false, voice: false, problem: false }
  expect(composerExpanded(rest)).toBe(false)
  expect(composerExpanded({ ...rest, focused: true })).toBe(true)
  expect(composerExpanded({ ...rest, drafted: true })).toBe(true)
  expect(composerExpanded({ ...rest, voice: true })).toBe(true)
  expect(composerExpanded({ ...rest, problem: true })).toBe(true)
})
