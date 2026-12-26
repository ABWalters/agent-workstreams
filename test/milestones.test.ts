import { afterEach, expect, test } from "bun:test"
import { planLines, planView } from "@threadwrangler/core"
import { tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

function booking(milestones = ["x Read the calendar", "> Free evenings", "Booking form"]) {
  const fixture = tempHub()
  cleanup = fixture.cleanup
  fixture.hub.create({ title: "Hall", owner: null, goal: "Book without a call.", milestones })
  const read = () => fixture.hub.get("hall")
  const states = () =>
    (read().milestones ?? []).map((m) => (m.reached ? "x" : m.started ? ">" : "-")).join("")
  return { ...fixture, read, states }
}

test("one note reaches milestones and says what is under way", () => {
  const { hub, read, states } = booking()
  expect(read().goal).toBe("Book without a call.")
  expect(states()).toBe("x>-")

  hub.notify("hall", "Free evenings show.", { done: [2], now: [3] })
  expect(states()).toBe("xx>")
  expect(hub.view("hall").notes[0]?.text).toBe("Free evenings show.")

  // A note alone moves nothing; `now` is everything under way.
  hub.notify("hall", "Still on the form.")
  expect(states()).toBe("xx>")
  hub.notify("hall", "Paused.", { now: [] })
  expect(states()).toBe("xx-")
})

test("a bad number saves neither the note nor a tick", () => {
  const { hub, states } = booking()
  expect(() => hub.notify("hall", "Done.", { done: [2, 4] })).toThrow("3. Booking form")
  expect(() => hub.notify("hall", "Done.", { done: [2], now: [2] })).toThrow("both")
  expect(states()).toBe("x>-")
  expect(hub.view("hall").notes).toHaveLength(0)
})

test("after the first list only notify moves a milestone", () => {
  const { hub, read, states } = booking()
  const reached = read().milestones?.[0]?.reached
  expect(() =>
    hub.setState("hall", "active", undefined, { milestones: ["x Booking form"] }),
  ).toThrow("only notify")

  hub.setState("hall", "active", undefined, {
    milestones: ["x Read the calendar", "Free evenings", "Booking form", "Go live"],
  })
  expect(states()).toBe("x>--")
  expect(read().milestones?.[0]?.reached).toBe(reached)
  expect(read().milestones?.[3]?.added).toBe(true)
  expect(read().goal).toBe("Book without a call.")

  hub.setState("hall", "active", undefined, { goal: "", milestones: [] })
  expect(read()).not.toHaveProperty("goal")
  expect(read()).not.toHaveProperty("milestones")
})

test("the limits are refused before anything is saved", () => {
  const { hub, read } = booking()
  const many = Array.from({ length: 13 }, (_, i) => `Outcome ${i}`)
  for (const plan of [
    { milestones: many },
    { milestones: ["A", "A"] },
    { goal: "g".repeat(101) },
  ]) {
    expect(() => hub.setState("hall", "blocked", undefined, plan)).toThrow()
  }
  expect(read().state).toBe("active")
})

test("under way is hollow once quiet, yours while waiting, and left open once finished", () => {
  const { hub, read } = booking()
  const marks = (stale: boolean, needs: boolean) =>
    planView(read(), {
      stale: stale ? { since: read().createdAt, minutes: 40 } : null,
      needs,
    })?.marks[1]
  expect([marks(false, false), marks(false, true), marks(true, true)]).toEqual([
    "now",
    "you",
    "quiet",
  ])

  hub.finish("hall")
  const plan = planView(read(), { stale: null, needs: false })
  expect(plan).toMatchObject({ count: "1 of 3", marks: ["reached", "ahead", "ahead"] })
  expect(plan?.leftOpen).toBe("Left open: Free evenings, Booking form")
})

test("a long list folds what is reached and most of what is ahead", () => {
  const list = ["x A", "x B", "x C", "> D", "E", "F", "G", "H", "I"]
  const { read } = booking(list)
  const plan = planView(read(), { stale: null, needs: false })
  if (!plan) throw new Error("no plan")
  expect(planLines(plan, false).map((l) => l.text)).toEqual([
    "Show the 3 reached",
    "D",
    "E",
    "F",
    "3 more ahead",
  ])
  expect(planLines(plan, true)).toHaveLength(9)
})
