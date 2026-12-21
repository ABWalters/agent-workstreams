import { describe, expect, test } from "bun:test"
import {
  askKeyIntent,
  nextOpen,
  openingSelection,
  REVIEW,
  reselect,
  type StepState,
  stepLabel,
  stepState,
} from "../src/ui/ask-stack.ts"

// A group's states, by question id. Anything not named is open.
const states =
  (map: Record<string, StepState>) =>
  (id: string): StepState =>
    map[id] ?? "open"

describe("an Asks group's next question", () => {
  test("wraps round the group and skips the drafted and the sent", () => {
    const stateOf = states({ b: "drafted", d: "sent" })
    expect(nextOpen(["a", "b", "c", "d"], stateOf, "c")).toBe("a")
    expect(nextOpen(["a", "b", "c", "d"], stateOf, "a")).toBe("c")
  })

  test("is null when no other question is open", () => {
    const stateOf = states({ b: "sent", c: "drafted" })
    expect(nextOpen(["a", "b", "c"], stateOf, "a")).toBeNull()
  })

  test("the question on which the search starts is not its own answer", () => {
    expect(nextOpen(["a"], states({}), "a")).toBeNull()
  })
})

describe("the selection when the questions change", () => {
  const before = ["a", "b", "c"]

  test("a removed question hands the selection to the next one left in the old order", () => {
    expect(reselect(before, ["a", "c"], "b")).toBe("c")
  })

  test("a removed last question falls back to the one before it, then to Review", () => {
    expect(reselect(before, ["a", "b"], "c")).toBe("b")
    expect(reselect(before, [], "c")).toBe(REVIEW)
  })

  test("a reorder keeps the selection on its question", () => {
    expect(reselect(before, ["c", "b", "a"], "b")).toBe("b")
  })

  test("an added question leaves the selection where it was", () => {
    expect(reselect(before, ["a", "x", "b", "c"], "b")).toBe("b")
  })

  test("Review is never moved", () => {
    expect(reselect(before, ["a"], REVIEW)).toBe(REVIEW)
  })
})

describe("the step a group opens on", () => {
  test("the first open question, or Review when none is open", () => {
    expect(openingSelection(["a", "b"], states({ a: "sent" }))).toBe("b")
    expect(openingSelection(["a", "b"], states({ a: "sent", b: "drafted" }))).toBe(REVIEW)
  })

  test("a sent answer wins over a draft on the same question", () => {
    expect(stepState(true, true)).toBe("sent")
    expect(stepState(false, true)).toBe("drafted")
    expect(stepState(false, false)).toBe("open")
  })
})

describe("what a key means in the card", () => {
  const key = (k: string, extra: Record<string, boolean> = {}) => ({ key: k, ...extra })

  test("digits pick the options, and the number after the last one opens the typed answer", () => {
    expect(askKeyIntent(key("1"), "card", 3)).toEqual({ type: "pick", index: 0 })
    expect(askKeyIntent(key("3"), "option", 3)).toEqual({ type: "pick", index: 2 })
    expect(askKeyIntent(key("4"), "card", 3)).toEqual({ type: "other" })
    expect(askKeyIntent(key("5"), "card", 3)).toBeNull()
    expect(askKeyIntent(key("0"), "card", 3)).toBeNull()
  })

  test("arrows and J/K step between questions, from the card or the step strip", () => {
    expect(askKeyIntent(key("ArrowRight"), "card", 2)).toEqual({ type: "step", delta: 1 })
    expect(askKeyIntent(key("ArrowLeft"), "strip", 2)).toEqual({ type: "step", delta: -1 })
    expect(askKeyIntent(key("j"), "option", 2)).toEqual({ type: "step", delta: 1 })
    expect(askKeyIntent(key("K"), "card", 2)).toEqual({ type: "step", delta: -1 })
  })

  test("in a text field, Enter goes on to the next open question and Esc leaves it", () => {
    expect(askKeyIntent(key("Enter"), "text", 3)).toEqual({ type: "nextOpen" })
    expect(askKeyIntent(key("Escape"), "text", 3)).toEqual({ type: "leave" })
  })

  test("a field keeps its own digits, arrows and letters", () => {
    expect(askKeyIntent(key("2"), "text", 3)).toBeNull()
    expect(askKeyIntent(key("ArrowLeft"), "text", 3)).toBeNull()
    expect(askKeyIntent(key("j"), "text", 3)).toBeNull()
  })

  test("nothing acts during IME composition or with a modifier held", () => {
    expect(askKeyIntent(key("1", { isComposing: true }), "card", 3)).toBeNull()
    expect(askKeyIntent(key("Enter", { isComposing: true }), "text", 3)).toBeNull()
    expect(askKeyIntent(key("j", { metaKey: true }), "card", 3)).toBeNull()
    expect(askKeyIntent(key("ArrowRight", { altKey: true }), "card", 3)).toBeNull()
  })
})

describe("the words a step says", () => {
  test("names the question, its state and whether it changed", () => {
    expect(
      stepLabel({
        number: 3,
        total: 4,
        question: "Which palette?",
        state: "drafted",
        changed: true,
      }),
    ).toBe("Question 3 of 4: Which palette?, drafted, changed")
    expect(
      stepLabel({ number: 1, total: 4, question: "What ships?", state: "open", changed: false }),
    ).toBe("Question 1 of 4: What ships?, not answered")
  })
})
