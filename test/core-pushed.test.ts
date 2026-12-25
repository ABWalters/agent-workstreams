import { expect, test } from "bun:test"
import { findPushed } from "../packages/core/src/pushed.ts"

const A = { origin: "https://a.example.com", id: "aaaa" }
const B = { origin: "https://b.example.com", id: "bbbb" }

test("a tapped push opens the thread on the server that sent it", async () => {
  const asked: string[] = []
  const follow = async (url: string) => {
    asked.push(url)
    if (url.startsWith(A.origin)) throw new Error("offline")
    return `${B.origin}/thread/my-work`
  }
  const found = { server: B.origin, id: "my-work" }
  expect(await findPushed([A, B], { ref: "r1", server: "bbbb" }, follow)).toEqual(found)
  expect(asked).toEqual([`${B.origin}/p/r1`])
  // No server named: each is asked, and an unreachable one does not stop the rest.
  expect(await findPushed([A, B], { ref: "r1" }, follow)).toEqual(found)
  expect(await findPushed([B], { ref: "r1" }, async () => `${B.origin}/`)).toBeNull()
})
