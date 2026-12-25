import { expect, test } from "bun:test"
import { createForgotten } from "../src/logic/forgotten.ts"

const A = "https://a.example.com"
const B = "https://b.example.com"

test("a removed server that was away is told again, unless it was added back", async () => {
  const kept = new Map<string, string>()
  const storage = {
    get: (k: string) => kept.get(k) ?? null,
    set: (k: string, v: string) => void kept.set(k, v),
  }
  const told: string[] = []
  let up = false
  const forgotten = createForgotten(storage, async (origin) => {
    told.push(origin)
    return up
  })
  await forgotten.forget(A)
  await forgotten.forget(B)
  up = true
  told.length = 0
  // B was added back.
  await forgotten.retry([B])
  await forgotten.retry([B])
  expect(told).toEqual([A])
})
