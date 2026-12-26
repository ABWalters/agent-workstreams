import { expect, test } from "bun:test"
import { statusLine } from "@threadwrangler/core"

const now = Date.parse("2026-03-10T12:00:00")
const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString()
const thread = (more: object = {}) => ({
  state: "active" as const,
  summary: "Booking page",
  updatedAt: before(1),
  ...more,
})
const note = (minutes: number) => ({
  type: "notification" as const,
  id: "n1",
  at: before(minutes),
  text: "Form half written",
})

test("shows the note with the note's own age, not the page's last write", () => {
  const line = statusLine(thread(), note(3), null, now)
  expect(line).toMatchObject({ text: "Form half written", age: "3 min", old: false })
  expect(line.said).toBe("Agent, 3 min ago")
})

test("a summary written after the note wins, with its own age", () => {
  const line = statusLine(thread({ summaryAt: before(2) }), note(9), null, now)
  expect(line).toMatchObject({ text: "Booking page", age: "2 min" })
  expect(statusLine(thread({ summaryAt: before(20) }), note(9), null, now).text).toBe(
    "Form half written",
  )
})

test("without a note it is the summary", () => {
  expect(statusLine(thread(), null, null, now).text).toBe("Booking page")
})

test("a stale thread's words are old and carry the time they were said", () => {
  const line = statusLine(thread(), note(112), { since: before(112), minutes: 112 }, now)
  expect(line.old).toBe(true)
  expect(line.age).not.toContain("min")
  expect(line.said).toBe(`Last word at ${line.age}. Nothing since.`)
})
