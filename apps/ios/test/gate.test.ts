import { expect, test } from "bun:test"
import { createGate } from "../src/logic/gate.ts"

test("once closed, nothing more is sent or stored", async () => {
  const done: string[] = []
  const gate = createGate()
  const send = gate.call(async (what: string) => void done.push(`sent ${what}`))
  const store = gate.write((what: string) => void done.push(`stored ${what}`))
  await send("a")
  store("a")
  gate.close()
  let settled = false
  void send("b").finally(() => {
    settled = true
  })
  store("b")
  await Promise.resolve()
  expect(done).toEqual(["sent a", "stored a"])
  expect(settled).toBe(false)
})
