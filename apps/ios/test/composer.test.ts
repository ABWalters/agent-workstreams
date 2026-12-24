import { expect, test } from "bun:test"
import { commandScript, receive } from "../src/logic/bridge-host.ts"

const HUB = "https://hub.example.com"

test("a composer state needs this load's secret like any request", () => {
  const event = { data: JSON.stringify({ message: {} }), url: `${HUB}/thread/a` }
  expect(receive(event, "s".repeat(64), HUB).kind).toBe("ignore")
})

test("a command reaches only a page on the hub's origin, with its text intact", () => {
  const text = 'a"; alert(1) //\u2028</script>'
  const script = commandScript({ type: "clear", seq: 3, drafts: { done: [text] } }, HUB)
  const seen: unknown[] = []
  class Event {
    constructor(
      readonly type: string,
      readonly init: { detail: unknown },
    ) {}
  }
  const run = (origin: string) =>
    new Function("window", "CustomEvent", script)(
      { origin, dispatchEvent: (e: Event) => seen.push(e.init.detail) },
      Event,
    )
  run("null")
  run(HUB)
  expect(seen).toEqual([{ type: "clear", seq: 3, drafts: { done: [text] } }])
})
