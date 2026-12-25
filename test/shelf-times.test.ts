import { describe, expect, test } from "bun:test"
import { sayTime, snoozeTimes } from "@threadwrangler/core"

const at = (text: string) => new Date(text)
const offered = (now: string) =>
  Object.fromEntries(snoozeTimes(at(now)).map((t) => [t.label, sayTime(t.at, at(now))]))

describe("snooze times", () => {
  test("3 hours, tomorrow at 09:00 and next Monday at 09:00", () => {
    expect(offered("2026-12-22T10:45")).toEqual({
      "3 hours": "today 13:45",
      Tomorrow: "tomorrow 09:00",
      "Next week": "Mon 09:00",
    })
  })

  test("on a Sunday next week is tomorrow, so it is not offered", () => {
    expect(Object.keys(offered("2026-12-27T10:00"))).toEqual(["3 hours", "Tomorrow"])
  })

  test("on a Monday next week is a full week away", () => {
    expect(offered("2026-12-28T10:00")["Next week"]).toBe("Mon 4 Jan 09:00")
  })
})
