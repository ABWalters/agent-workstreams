import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { join } from "node:path"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { expoProvider, type PushMessage, type PushProvider } from "../src/push/expo.ts"
import { Push } from "../src/push/push.ts"
import { MAX_TOKENS, PushTokens } from "../src/push/tokens.ts"
import { submitSeen, tempHub } from "./support.ts"

const TOKEN = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]"
const token = (n: number) => `ExponentPushToken[device-number-${n}]`
const ASK = `<Ask question="Ship the secret project?">
  <Option id="yes">Yes</Option>
  <Option id="no">No</Option>
</Ask>`

const NEEDS_ON = () => ({
  quietDays: [],
  windows: [],
  zone: "UTC",
  pauseUntil: null,
  skipUntil: null,
  after: "summary" as const,
  notify: { needs: true, finished: false },
})
const cleanups: (() => void)[] = []
afterEach(() => {
  for (const done of cleanups.splice(0)) done()
})

function fixture() {
  const { hub, root, cleanup } = tempHub()
  cleanups.push(cleanup)
  const sent: PushMessage[] = []
  const gone = new Set<string>()
  const dead = new Set<string>()
  let clock = 1_000_000
  const provider: PushProvider = {
    async send(message) {
      sent.push(message)
      return gone.has(message.to) ? { gone: true } : { gone: false, ticket: `t-${message.to}` }
    },
    async receipts(tickets) {
      return { done: tickets, gone: tickets.filter((t) => dead.has(t.slice(2))) }
    },
  }
  const push = new Push(root, hub, provider, () => clock, NEEDS_ON)
  const later = (minutes: number) => {
    clock += minutes * 60_000
  }
  return { hub, root, push, sent, gone, dead, later, provider }
}

function ask(hub: ReturnType<typeof fixture>["hub"], title = "Secret project") {
  const { id } = hub.create({ title, owner: "ses_owner" })
  hub.putBlock(id, "q", ASK)
  return id
}

describe("push", () => {
  test("titles each phone's push with its own name for the server, and says which it is", async () => {
    const { hub, root, push, sent } = fixture()
    push.tokens.add(token(1), " Work\nshop ")
    push.tokens.add(token(2))
    ask(hub)
    await push.settled()
    expect(sent.map((m) => m.title)).toEqual(["Work shop", "Threadwrangler"])
    const id = push.tokens.id()
    expect(sent.map((m) => m.data.server)).toEqual([id, id])
    expect(new PushTokens(root).id()).toBe(id)
    expect(new PushTokens(root).name(token(1))).toBe("Work shop")
  })

  test("sends nothing until a phone has registered", async () => {
    const { hub, push, sent } = fixture()
    ask(hub)
    await push.settled()
    expect(sent).toEqual([])
  })

  test("sends one generic push when a thread newly needs the user", async () => {
    const { hub, push, sent, later } = fixture()
    push.tokens.add(TOKEN)
    const id = ask(hub)
    hub.notify(id, "still waiting")
    await push.settled()
    expect(sent).toHaveLength(1)
    const [message] = sent as [PushMessage]
    expect(message).toMatchObject({ title: "Threadwrangler", body: "A thread needs you" })
    expect(JSON.stringify(message).toLowerCase()).not.toContain("secret")
    expect(push.resolve(message.data.ref)).toBe(id)

    // Answered, then asked again: news once more.
    submitSeen(hub, id, [{ kind: "answer", block: "q", choice: ["yes"] }])
    later(30)
    hub.putBlock(id, "again", ASK)
    await push.settled()
    expect(sent).toHaveLength(2)
  })

  test("does not announce what already waited at start", async () => {
    const { hub, root, sent, provider } = fixture()
    const id = ask(hub)
    const restarted = new Push(root, hub, provider)
    restarted.tokens.add(TOKEN)
    hub.notify(id, "note")
    await restarted.settled()
    expect(sent).toEqual([])
  })

  test("forgets a token the service reports gone, at once or by receipt", async () => {
    const { hub, push, gone, dead, later } = fixture()
    push.tokens.add(token(1))
    push.tokens.add(token(2))
    gone.add(token(1))
    ask(hub, "One")
    await push.settled()
    expect(push.tokens.list()).toEqual([token(2)])
    dead.add(token(2))
    later(30)
    ask(hub, "Two")
    await push.settled()
    expect(push.tokens.list()).toEqual([])
  })

  test("keeps a few checked tokens; the oldest makes way", () => {
    const { push, root } = fixture()
    for (let n = 0; n <= MAX_TOKENS; n++) push.tokens.add(token(n))
    expect(push.tokens.list()).toHaveLength(MAX_TOKENS)
    expect(push.tokens.list()).not.toContain(token(0))
    for (const bad of ["x", 5, null, "ExponentPushToken[a b c d e f]", `${TOKEN}\n`]) {
      expect(() => push.tokens.add(bad)).toThrow()
    }
    expect(new PushTokens(root).list()).toEqual(push.tokens.list())
    expect(readFileSync(join(root, "push.json"), "utf8")).toContain("salt")
  })
})

describe("push routes", () => {
  async function serve() {
    const { hub, push } = fixture()
    const server: Server = createServer(
      createHandler({
        hub,
        push,
        viewerDir: "/nowhere",
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1",
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    cleanups.push(() => server.close())
    const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
    const call = (method: string, headers: Record<string, string> = {}, value: unknown = TOKEN) =>
      fetch(`${base}/api/push/tokens`, {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ token: value }),
      })
    return { hub, push, base, call }
  }

  test("registers and unregisters", async () => {
    const { push, call } = await serve()
    expect((await call("POST")).status).toBe(204)
    expect(push.tokens.list()).toEqual([TOKEN])
    expect((await call("DELETE")).status).toBe(204)
    expect(push.tokens.list()).toEqual([])
    expect((await call("POST", {}, "nonsense")).status).toBe(400)
    expect((await call("POST", {}, "x".repeat(5000))).status).toBe(413)
  })

  test("is behind the same Origin and content type guard", async () => {
    const { push, call } = await serve()
    expect((await call("POST", { origin: "https://evil.test" })).status).toBe(403)
    expect((await call("POST", { "content-type": "text/plain" })).status).toBe(415)
    expect(push.tokens.list()).toEqual([])
  })

  test("a tapped push lands on its thread, anything else on Home", async () => {
    const { hub, push, base } = await serve()
    const id = ask(hub)
    const go = async (ref: string) =>
      (await fetch(`${base}/p/${ref}`, { redirect: "manual" })).headers.get("location")
    expect(await go(push.tokens.ref(id))).toBe(`/thread/${id}`)
    expect(await go("0".repeat(24))).toBe("/")
  })
})

describe("Expo provider", () => {
  const answering = (data: unknown) =>
    expoProvider((async () => Response.json({ data })) as unknown as typeof fetch)
  const message = { to: TOKEN, title: "t", body: "b", data: { ref: "r", server: "s1" } }

  test("reads tickets and receipts", async () => {
    const unregistered = { status: "error", details: { error: "DeviceNotRegistered" } }
    const ok = answering([{ status: "ok", id: "1" }])
    expect(await ok.send(message)).toEqual({ gone: false, ticket: "1" })
    expect(await answering([unregistered]).send(message)).toEqual({ gone: true })
    await expect(answering([{ status: "error" }]).send(message)).rejects.toThrow()
    const receipts = answering({ a: unregistered, b: { status: "ok" } })
    expect(await receipts.receipts(["a", "b", "c"])).toEqual({ done: ["a", "b"], gone: ["a"] })
  })
})

describe("push after a reply", () => {
  test("is not repeated for a question the user was told of", async () => {
    const { hub, push, sent, later } = fixture()
    push.tokens.add(TOKEN)
    const id = ask(hub)
    await push.settled()
    later(60)
    hub.putBlock(id, "other", "Some context.")
    submitSeen(hub, id, [{ kind: "comment", block: "other", text: "Why?" }])

    hub.notify(id, "not yet delivered")
    await hub.flushHeld()
    hub.notify(id, "Answered your comment.")
    push.tick()
    await push.settled()

    expect(hub.needsUser(id)).toBe(true)
    expect(sent).toHaveLength(1)
  })

  test("is sent for a question added after the reply", async () => {
    const { hub, push, sent, later } = fixture()
    push.tokens.add(TOKEN)
    const id = ask(hub)
    await push.settled()
    later(60)
    hub.putBlock(id, "other", "Some context.")
    submitSeen(hub, id, [{ kind: "comment", block: "other", text: "Why?" }])
    await hub.flushHeld()
    hub.notify(id, "Answered your comment.")

    hub.putBlock(id, "second", ASK)
    push.tick()
    await push.settled()

    expect(sent).toHaveLength(2)
  })

  test("is sent when the reply brings a new question", async () => {
    const { hub, push, sent, later } = fixture()
    push.tokens.add(TOKEN)
    const id = ask(hub)
    await push.settled()
    later(60)
    hub.putBlock(id, "other", "Some context.")
    submitSeen(hub, id, [{ kind: "comment", block: "other", text: "Why?" }])
    await hub.flushHeld()

    hub.putBlock(id, "second", ASK)
    push.tick()
    await push.settled()

    expect(sent).toHaveLength(2)
  })
})
