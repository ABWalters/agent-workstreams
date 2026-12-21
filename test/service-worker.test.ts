import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"

const PROXY_NAME = "hub.example.test"

// Runs the real public/sw.js with stub globals, then sends it one request.
type FakeRequest = { url: string; method: string; mode: string }
async function serveWorker(upstream: () => Promise<Response>) {
  const listeners = new Map<string, (event: unknown) => void>()
  const offline = new Response("offline page")
  const caches = {
    open: async () => ({ addAll: async () => {}, put: async () => {} }),
    keys: async () => [],
    delete: async () => true,
    match: async (req: string | FakeRequest) =>
      (typeof req === "string" ? req : new URL(req.url).pathname) === "/offline.html"
        ? offline.clone()
        : undefined,
  }
  const self = {
    location: { origin: "https://hub.example.test" },
    addEventListener: (type: string, fn: (event: unknown) => void) => listeners.set(type, fn),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  }
  const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8")
  new Function("self", "caches", "fetch", source)(self, caches, upstream)
  return async (req: FakeRequest): Promise<Response> => {
    const seen: { answer?: Promise<Response> } = {}
    const respondWith = (p: Promise<Response>) => {
      seen.answer = p
    }
    listeners.get("fetch")?.({ request: req, respondWith })
    if (!seen.answer) throw new Error("the worker did not answer the request")
    return seen.answer
  }
}

const page = (path: string): FakeRequest => ({
  url: `https://${PROXY_NAME}${path}`,
  method: "GET",
  mode: "navigate",
})

describe("the service worker's offline page", () => {
  test.each([502, 503, 504])(
    "a navigation answered %i by the proxy shows the offline page, not the error",
    async (status) => {
      const run = await serveWorker(async () => new Response("gateway", { status }))
      expect(await (await run(page("/"))).text()).toBe("offline page")
    },
  )

  test("a navigation whose fetch fails shows the offline page", async () => {
    const run = await serveWorker(async () => {
      throw new TypeError("network down")
    })
    expect(await (await run(page("/"))).text()).toBe("offline page")
  })

  test("a live hub page passes through unchanged", async () => {
    const run = await serveWorker(async () => new Response("hub page", { status: 200 }))
    expect(await (await run(page("/"))).text()).toBe("hub page")
  })

  test("a gateway error on a built asset is passed on as is", async () => {
    const run = await serveWorker(async () => new Response("gateway", { status: 502 }))
    const asset = { url: `https://${PROXY_NAME}/assets/app.js`, method: "GET", mode: "no-cors" }
    expect((await run(asset)).status).toBe(502)
  })
})
