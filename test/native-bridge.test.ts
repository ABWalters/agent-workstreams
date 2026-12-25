import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test"
import { parseReply, parseRequest, READY_EVENT, REPLY_EVENT } from "@threadwrangler/contract"
import { installDom } from "../testing/dom.ts"

let dom: ReturnType<typeof installDom>
let native: typeof import("../src/ui/native.ts")

beforeAll(async () => {
  dom = installDom()
  native = await import("../src/ui/native.ts")
})
afterAll(() => dom.restore())

const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
  window.threadwranglerNative = undefined
})

type Sent = { id: string; type: string }

// A shell that answers each request with `payload`, as the app does.
function shell(capabilities: string[], payload: object = {}) {
  const sent: Sent[] = []
  window.threadwranglerNative = {
    capabilities,
    send: (message) => {
      const request = message as Sent
      sent.push(request)
      queueMicrotask(() => {
        const detail = { v: 1, id: request.id, type: "ok", payload }
        window.dispatchEvent(new dom.win.CustomEvent(REPLY_EVENT, { detail }) as unknown as Event)
      })
    },
  }
  return sent
}

describe("bridge contract", () => {
  test("unknown versions and types are unsupported, bad payloads are errors", () => {
    const answer = (value: object) => {
      const got = parseRequest({ v: 1, id: "a", payload: {}, ...value })
      return got.ok ? "ok" : got.answer?.type
    }
    expect(answer({ type: "push.register" })).toBe("ok")
    expect(answer({ type: "push.register", v: 2 })).toBe("unsupported")
    expect(answer({ type: "constructor" })).toBe("unsupported")
    expect(answer({ type: "haptics.play", payload: { kind: "boom" } })).toBe("error")
    expect(parseRequest({ type: "push.register" })).toEqual({ ok: false, answer: null })
    expect(parseReply({ v: 1, id: "a", type: "nope", payload: {} })).toBeNull()
  })
})

describe("viewer adapter", () => {
  test("in a browser, or without the capability, requests are unsupported", async () => {
    expect((await native.request("push.register")).type).toBe("unsupported")
    const sent = shell(["haptics"])
    expect((await native.request("push.register")).type).toBe("unsupported")
    expect(sent).toEqual([])
  })

  test("registers the shell's push token with the hub once the shell appears", async () => {
    const posted: { url: string; body: string }[] = []
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      posted.push({ url, body: String(init.body) })
      return new Response(null, { status: 204 })
    }) as unknown as typeof fetch
    native.registerPush()
    shell(["push"], { token: "ExponentPushToken[abc]" })
    window.dispatchEvent(new dom.win.Event(READY_EVENT) as unknown as Event)
    await new Promise((done) => setTimeout(done, 10))
    expect(posted).toEqual([
      { url: "/api/push/tokens", body: JSON.stringify({ token: "ExponentPushToken[abc]" }) },
    ])
  })
})
