// Settings on the hub: held pushes and the one summary, restarts, and the write-only voice key.
import { afterEach, describe, expect, spyOn, test } from "bun:test"
import { readFileSync, statSync } from "node:fs"
import { createServer, request, type Server } from "node:http"
import { join } from "node:path"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts, isPrivateName } from "../src/http/security.ts"
import { loadVoiceConfig } from "../src/http/voice.ts"
import { Hub } from "../src/hub/hub.ts"
import type { PushMessage, PushProvider } from "../src/push/expo.ts"
import { Push } from "../src/push/push.ts"
import { SettingsStore } from "../src/settings/store.ts"
import { VoiceKey } from "../src/settings/voice-key.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen, tempHub } from "./support.ts"

const TOKEN = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]"
const ASK = `<Ask question="Which one?">
  <Option id="a">A</Option>
  <Option id="b">B</Option>
</Ask>`
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const done of cleanups.splice(0)) done()
})

function fixture(start = "2026-12-16T23:00:00Z") {
  const { hub, root, cleanup } = tempHub()
  cleanups.push(cleanup)
  const sent: PushMessage[] = []
  const provider: PushProvider = {
    async send(message) {
      sent.push(message)
      return { gone: false }
    },
    async receipts(tickets) {
      return { done: tickets, gone: [] }
    },
  }
  const clock = { at: Date.parse(start) }
  const now = () => clock.at
  const defaults = {
    zone: "Europe/London",
    nudgeMinutes: 30,
    undoSeconds: 5,
    languages: [],
    model: "test-model",
  }
  // What a start of the hub builds; calling it again is a restart over the same files.
  const boot = () => {
    const store = new SettingsStore(root, defaults, now)
    if (!store.chosen().notify) store.patch({ notify: { needs: true } })
    const push = new Push(root, hub, provider, now, () => store.get())
    cleanups.push(() => push.close())
    return { store, push }
  }
  const to = (iso: string) => {
    clock.at = Date.parse(iso)
  }
  const ask = (title: string) => {
    const { id } = hub.create({ title, owner: "ses_owner" })
    hub.putBlock(id, "q", ASK)
    return id
  }
  return { hub, root, sent, now, to, ask, boot }
}

const nights = { windows: [{ days: EVERY_DAY, from: 22 * 60, to: 7 * 60 }] }

describe("notifications and quiet times", () => {
  test("held while quiet, then one summary of what still needs the user", async () => {
    const f = fixture()
    const { store, push } = f.boot()
    push.tokens.add(TOKEN)
    store.patch(nights)
    const answered = f.ask("one")
    f.ask("two")
    f.ask("three")
    push.tick()
    expect(f.sent).toEqual([])
    submitSeen(f.hub, answered, [{ kind: "answer", block: "q", choice: ["a"] }])
    f.to("2026-12-17T07:00:00Z")
    push.tick()
    push.tick()
    await push.settled()
    expect(f.sent.map((m) => m.body)).toEqual(["2 workstreams need you"])
    expect(f.sent[0]?.data).toEqual({ ref: "home" })
  })

  test("a restart keeps what was held, and sends the summary once", async () => {
    const f = fixture()
    const first = f.boot()
    first.push.tokens.add(TOKEN)
    first.store.patch(nights)
    f.ask("one")
    first.push.close()
    f.to("2026-12-17T08:00:00Z")
    const second = f.boot()
    second.push.start()
    await second.push.settled()
    second.push.close()
    const third = f.boot()
    third.push.start()
    await third.push.settled()
    expect(f.sent.map((m) => m.body)).toEqual(["1 workstream needs you"])
  })

  test("a reply that ends a snooze while quiet is counted in the summary", async () => {
    const f = fixture()
    const { store, push } = f.boot()
    push.tokens.add(TOKEN)
    const id = f.hub.create({ title: "one", owner: "ses_owner" }).id
    f.hub.putBlock(id, "q", ASK)
    submitSeen(f.hub, id, [{ kind: "answer", block: "q", choice: ["a"] }])
    await f.hub.flushHeld()
    f.hub.shelf.act(id, "snooze", "reply")
    store.patch(nights)
    f.hub.finish(id)
    f.to("2026-12-17T07:00:00Z")
    push.tick()
    await push.settled()
    expect(f.sent.map((m) => m.body)).toEqual(["A workstream needs you", "1 workstream needs you"])
  })

  test("nothing is sent after quiet when the user chose so, or all was answered", async () => {
    const f = fixture()
    const { store, push } = f.boot()
    push.tokens.add(TOKEN)
    store.patch({ ...nights, after: "nothing" })
    f.ask("one")
    f.to("2026-12-17T07:00:00Z")
    push.tick()
    store.patch({ after: "summary" })
    push.tick()
    await push.settled()
    expect(f.sent).toEqual([])
  })

  test("a pause ends with the summary, and so does skipping a quiet time", async () => {
    const f = fixture("2026-12-16T12:00:00Z")
    const { store, push } = f.boot()
    push.tokens.add(TOKEN)
    store.onChange(() => push.tick())
    store.patch({ pauseUntil: "2026-12-16T13:00:00Z" })
    f.ask("one")
    store.patch({ pauseUntil: null })
    f.to("2026-12-16T23:00:00Z")
    store.patch(nights)
    f.ask("two")
    store.patch({ skip: true })
    await push.settled()
    expect(f.sent.map((m) => m.body)).toEqual(["1 workstream needs you", "1 workstream needs you"])
  })

  test("a finished workstream notifies only when that event is on", async () => {
    const f = fixture("2026-12-16T12:00:00Z")
    const { store, push } = f.boot()
    push.tokens.add(TOKEN)
    f.hub.finish(f.hub.create({ title: "off", owner: null }).id)
    store.patch({ notify: { finished: true } })
    f.hub.finish(f.hub.create({ title: "on", owner: null }).id)
    await push.settled()
    expect(f.sent.map((m) => m.body)).toEqual(["A workstream finished"])
  })

  test("the zone follows a device, unless it was fixed", () => {
    const { store } = fixture().boot()
    expect(store.patch({ deviceZone: "Asia/Tokyo" }).zone).toBe("Asia/Tokyo")
    store.patch({ zoneMode: "fixed" })
    expect(store.patch({ deviceZone: "Europe/Berlin" }).zone).toBe("Asia/Tokyo")
  })

  test("a test reaches only the asking device, even while quiet, and not in a row", async () => {
    const f = fixture()
    const { store, push } = f.boot()
    push.tokens.add(TOKEN)
    push.tokens.add("ExponentPushToken[other-device-000]")
    store.patch(nights)
    await push.test(TOKEN)
    expect(f.sent.map((m) => m.to)).toEqual([TOKEN])
    await expect(push.test(TOKEN)).rejects.toThrow(/just sent/)
  })

  test("the chosen undo time is what a send holds for", () => {
    const f = fixture()
    const { store } = f.boot()
    const chosen = () => store.chosen()
    const hub = new Hub(new Store(f.root), async () => ({ delivered: true }), { chosen })
    const id = f.ask("one")
    store.patch({ undoSeconds: 30 })
    const batch = hub.submitBatch(id, [{ kind: "comment", block: "q", text: "hi" }])
    expect(Date.parse(batch.holdUntil) - Date.parse(batch.at)).toBe(30_000)
  })
})

const SECRET = "sk-test-very-secret-0123456789"

describe("the voice key", () => {
  async function serve(env: Record<string, string> = {}, reply = 200) {
    const f = fixture()
    const { store, push } = f.boot()
    const server = loadVoiceConfig(f.root, env)
    const used: string[] = []
    const fetcher = (async (_url: string, init: RequestInit) => {
      used.push(new Headers(init.headers).get("authorization") ?? "")
      return new Response(JSON.stringify({ text: "" }), { status: reply })
    }) as unknown as typeof fetch
    const key = new VoiceKey(f.root, server, () => store.chosen(), fetcher)
    const listening: Server = createServer(
      createHandler({
        hub: f.hub,
        viewerDir: join(f.root, "none"),
        allowed: allowedHosts("127.0.0.1", ["hub.example.com", "hub.example.ts.net"]),
        publicUrl: "http://127.0.0.1",
        push,
        settings: { store, key, defaultModel: server.model },
      }),
    )
    await new Promise<void>((done) => listening.listen(0, "127.0.0.1", done))
    cleanups.push(() => listening.close())
    const port = (listening.address() as { port: number }).port
    const call = (method: string, path: string, body?: unknown, headers = {}) =>
      new Promise<{ status: number; text: string }>((done, fail) => {
        const req = request(
          {
            port,
            method,
            path,
            headers: { "content-type": "application/json", host: "localhost", ...headers },
          },
          (res) => {
            let text = ""
            res.on("data", (chunk) => {
              text += chunk
            })
            res.on("end", () => done({ status: res.statusCode ?? 0, text }))
          },
        )
        req.on("error", fail)
        req.end(body === undefined ? undefined : JSON.stringify(body))
      })
    return { f, call, used, key }
  }

  test("is saved, used and never sent back or logged", async () => {
    const logs: string[] = []
    const spy = spyOn(console, "error").mockImplementation((...a) => void logs.push(a.join(" ")))
    cleanups.push(() => spy.mockRestore())
    const { f, call, used, key } = await serve({ OPENAI_API_KEY: "sk-from-the-server-000" })
    expect((await call("GET", "/api/settings")).text).toContain('"source":"server"')
    const saved = await call("PUT", "/api/settings/voice-key", { key: SECRET })
    expect(saved.status).toBe(200)
    expect(saved.text).toContain('"source":"saved"')
    expect(used).toEqual([`Bearer ${SECRET}`])
    await key.transcriber()?.(new Uint8Array([1]), "audio/wav", "wav")
    expect(used.at(-1)).toBe(`Bearer ${SECRET}`)
    for (const text of [saved.text, (await call("GET", "/api/settings")).text, ...logs]) {
      expect(text).not.toContain(SECRET)
    }
    expect(statSync(join(f.root, "voice-key.json")).mode & 0o777).toBe(0o600)
    expect((await call("DELETE", "/api/settings/voice-key")).text).toContain('"source":"server"')
  })

  test("a refused key is not saved", async () => {
    const { call } = await serve({}, 401)
    const res = await call("PUT", "/api/settings/voice-key", { key: SECRET })
    expect(res.status).toBe(422)
    expect(res.text).not.toContain(SECRET)
    expect((await call("GET", "/api/settings")).text).toContain('"source":"none"')
  })

  test("changes only over a private network", async () => {
    const { f, call } = await serve()
    const body = { key: SECRET }
    const path = "/api/settings/voice-key"
    for (const headers of [
      { host: "hub.example.com" },
      { host: "hub.example.ts.net", "tailscale-funnel-request": "?1" },
    ]) {
      expect((await call("PUT", path, body, headers)).status).toBe(403)
      expect((await call("DELETE", path, undefined, headers)).status).toBe(403)
    }
    expect(() => readFileSync(join(f.root, "voice-key.json"))).toThrow()
    const tailnet = { host: "hub.example.ts.net" }
    expect((await call("PUT", path, body, tailnet)).status).toBe(200)
  })

  test("which names and addresses are private", () => {
    for (const name of [
      "localhost",
      "10.1.2.3",
      "100.101.1.1",
      "::1",
      "fd7a::1",
      "box",
      "a.local",
    ]) {
      expect([name, isPrivateName(name)]).toEqual([name, true])
    }
    for (const name of [
      "example.com",
      "8.8.8.8",
      "100.200.1.1",
      "2001:db8::1",
      "ts.net.evil.com",
    ]) {
      expect([name, isPrivateName(name)]).toEqual([name, false])
    }
  })

  test("the OpenAI address cannot be set from a client, nor any unknown field", async () => {
    const { call } = await serve()
    const res = await call("PATCH", "/api/settings", { baseUrl: "https://example.com" })
    expect(res.status).toBe(400)
  })
})
