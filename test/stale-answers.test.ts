import { describe, expect, test } from "bun:test"
import { submitSeen, tempHub } from "./support.ts"

// An answer counts only for the Ask it answered. Edit the question or an option and the question is
// open again; answer the new wording and it counts. Steps are tied to their own text, not position.

const ask = (question: string, labelA = "Ship it") => `<Ask question="${question}">
  <Option id="a">${labelA}</Option>
  <Option id="b">Wait</Option>
</Ask>`

const plan = (...lines: string[]) =>
  `<Steps>\n${lines.map((l) => `<Step owner="Agent" when="today">${l}</Step>`).join("\n")}\n</Steps>`

function answer(
  hub: ReturnType<typeof tempHub>["hub"],
  ws: string,
  block: string,
  choice: string[],
) {
  return submitSeen(hub, ws, [{ kind: "answer", block, choice }])
}

function blockOf(hub: ReturnType<typeof tempHub>["hub"], ws: string, block: string) {
  const found = hub.view(ws).blocks.find((b) => b.id === block)
  if (!found) throw new Error(`no block ${block}`)
  return found
}

describe("an answer counts only for the Ask it answered", () => {
  test("changing an option's label reopens the question; reverting it counts the old answer", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Ship", owner: null })
    hub.putBlock("ship", "decide", ask("Ship now?"))
    answer(hub, "ship", "decide", ["a"])
    expect(blockOf(hub, "ship", "decide").answered).toBe(true)

    hub.putBlock("ship", "decide", ask("Ship now?", "Ship it today"))
    const reopened = blockOf(hub, "ship", "decide")
    expect(reopened.answered).toBe(false)
    expect(reopened.chosen).toEqual([])
    // The new wording can be answered; the old answer is not a duplicate of it.
    expect(() => answer(hub, "ship", "decide", ["a"])).not.toThrow()
    expect(blockOf(hub, "ship", "decide").answered).toBe(true)

    hub.putBlock("ship", "decide", ask("Ship now?"))
    expect(blockOf(hub, "ship", "decide").answered).toBe(true)
    fixture.cleanup()
  })

  test("changing the question text reopens it", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Ship", owner: null })
    hub.putBlock("ship", "decide", ask("Ship now?"))
    answer(hub, "ship", "decide", ["b"])
    hub.putBlock("ship", "decide", ask("Ship on Friday?"))
    expect(blockOf(hub, "ship", "decide").answered).toBe(false)
    fixture.cleanup()
  })

  test("in an Asks group, editing one question leaves the others answered", () => {
    const fixture = tempHub()
    const { hub } = fixture
    const group = (second: string) => `<Asks title="Release">
  <Ask id="scope" question="What ships?">
    <Option id="core">Core</Option>
    <Option id="all">Everything</Option>
  </Ask>
  <Ask id="date" question="${second}">
    <Option id="week">This week</Option>
    <Option id="month">Next month</Option>
  </Ask>
</Asks>`
    hub.create({ title: "Release", owner: null })
    hub.putBlock("release", "plan", group("When?"))
    submitSeen(hub, "release", [
      { kind: "answer", block: "plan", question: "scope", choice: ["core"] },
      { kind: "answer", block: "plan", question: "date", choice: ["week"] },
    ])
    expect(blockOf(hub, "release", "plan").answered).toBe(true)

    hub.putBlock("release", "plan", group("By when?"))
    const view = blockOf(hub, "release", "plan")
    expect(view.questions?.map((q) => q.answered)).toEqual([true, false])
    expect(view.answered).toBe(false)
    fixture.cleanup()
  })

  test("a stale answer does not stop a new answer from being accepted", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Ship", owner: null })
    hub.putBlock("ship", "decide", ask("Ship now?"))
    answer(hub, "ship", "decide", ["a"])
    hub.putBlock("ship", "decide", ask("Ship now?", "Ship it today"))
    expect(() => answer(hub, "ship", "decide", ["a"])).not.toThrow()
    // The same wording again is already answered by the batch just made.
    expect(() => answer(hub, "ship", "decide", ["a"])).toThrow(/already answered/)
    fixture.cleanup()
  })
})

describe("a Steps drop is tied to the step, not its position", () => {
  test("a step left out stays out when the plan is reordered", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Plan", owner: null })
    hub.putBlock("plan", "steps", plan("Swap the theme", "Update the screenshots"))
    const first = blockOf(hub, "plan", "steps").steps?.[0]
    expect(first).toBeDefined()
    submitSeen(hub, "plan", [{ kind: "leave", block: "steps", step: first?.id ?? "" }])

    hub.putBlock("plan", "steps", plan("Update the screenshots", "Swap the theme"))
    const steps = blockOf(hub, "plan", "steps").steps ?? []
    expect(steps.map((s) => [s.text, s.out])).toEqual([
      ["Update the screenshots", false],
      ["Swap the theme", true],
    ])
    fixture.cleanup()
  })

  test("a step whose text changed can no longer be left out by its old id", () => {
    const fixture = tempHub()
    const { hub } = fixture
    hub.create({ title: "Plan", owner: null })
    hub.putBlock("plan", "steps", plan("Swap the theme"))
    const oldId = blockOf(hub, "plan", "steps").steps?.[0]?.id ?? ""
    hub.putBlock("plan", "steps", plan("Swap the theme to v2"))
    expect(() => submitSeen(hub, "plan", [{ kind: "leave", block: "steps", step: oldId }])).toThrow(
      /no step/,
    )
    fixture.cleanup()
  })
})
