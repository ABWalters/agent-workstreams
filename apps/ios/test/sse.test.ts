import { describe, expect, test } from "bun:test"
import { openStream, type StreamFetch } from "../src/logic/sse.ts"

const encode = (text: string) => new TextEncoder().encode(text)
const wait = (ms = 20) => new Promise((done) => setTimeout(done, ms))

// Each connection serves the next list of chunks, then ends.
function server(connections: string[][]) {
  const fetch: StreamFetch = async () => {
    const chunks = connections.shift() ?? []
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: async () => {
            const next = chunks.shift()
            return next === undefined ? { done: true } : { done: false, value: encode(next) }
          },
        }),
      },
    }
  }
  return fetch
}

describe("the live stream", () => {
  test("delivers events split across chunks, skips pings and reconnects", async () => {
    const got: string[] = []
    let opened = 0
    let broke = 0
    const stream = openStream(
      "/events",
      server([[": ping\n\nevent: cha", 'nge\ndata: {"a":1}\n\n'], ["event: change\ndata: 2\n\n"]]),
      { retryMs: 1 },
    )
    stream.addEventListener("change", (e) => got.push(e.data))
    stream.onopen = () => opened++
    stream.onerror = () => broke++
    await wait()
    stream.close()
    expect(got).toEqual(['{"a":1}', "2"])
    expect(opened).toBeGreaterThan(1)
    expect(broke).toBeGreaterThan(0)
  })

  test("stays closed", async () => {
    let calls = 0
    const stream = openStream(
      "/events",
      async () => {
        calls++
        throw new Error("down")
      },
      { retryMs: 1 },
    )
    stream.close()
    await wait()
    expect(calls).toBe(1)
  })
})
