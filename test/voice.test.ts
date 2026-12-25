import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { join } from "node:path"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import {
  DAILY_SECONDS,
  loadVoiceConfig,
  openAiTranscriber,
  type Transcriber,
  Voice,
} from "../src/http/voice.ts"
import { tempHub } from "./support.ts"

const tmp = () => process.env.TMPDIR ?? "/tmp"
const clip = (bytes = 2000) => Buffer.alloc(bytes, 1).toString("base64")
const body = (over: Record<string, unknown> = {}) => ({
  audio: clip(),
  mime: "audio/webm;codecs=opus",
  seconds: 12,
  ...over,
})

let server: Server
let port: number
let cleanup: () => void
let fake: Transcriber | null
let voice: Voice
const calls: { mime: string; bytes: number }[] = []
let gate: Promise<void> | null = null

beforeAll(async () => {
  const fixture = tempHub()
  cleanup = fixture.cleanup
  fake = async (audio, mime) => {
    calls.push({ mime, bytes: audio.byteLength })
    if (gate) await gate
    return "  Roll out Friday, aber nur nach dem Backup.  "
  }
  voice = new Voice(() => fake)
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: tmp(),
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1:0",
      voice,
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  port = (server.address() as { port: number }).port
})
afterAll(() => {
  server.close()
  cleanup()
})

const post = (payload: unknown, headers: Record<string, string> = {}) =>
  fetch(`http://127.0.0.1:${port}/api/transcribe`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload),
  })

describe("POST /api/transcribe", () => {
  test("returns the trimmed text and sends the audio on without storing it", async () => {
    const res = await post(body())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: "Roll out Friday, aber nur nach dem Backup." })
    expect(calls.at(-1)).toEqual({ mime: "audio/webm", bytes: 2000 })
  })

  test("keeps the JSON-only and Origin guards", async () => {
    const plain = await fetch(`http://127.0.0.1:${port}/api/transcribe`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "x",
    })
    expect(plain.status).toBe(415)
    const cross = await post(body(), { origin: "https://evil.example" })
    expect(cross.status).toBe(403)
  })

  test("refuses formats that are not audio, long takes, big files and bad base64", async () => {
    expect((await post(body({ mime: "video/mp4" }))).status).toBe(400)
    expect((await post(body({ mime: "text/html" }))).status).toBe(400)
    expect((await post(body({ seconds: 310 }))).status).toBe(413)
    expect((await post(body({ seconds: 0 }))).status).toBe(400)
    expect((await post(body({ audio: clip(4 * 1024 * 1024 + 10) }))).status).toBe(413)
    expect((await post(body({ audio: "not base64!!" }))).status).toBe(400)
    expect((await post(body({ audio: "" }))).status).toBe(400)
    expect((await post(body({ mime: "audio/mp4" }))).status).toBe(200)
  })

  test("takes one request at a time", async () => {
    let open: () => void = () => {}
    gate = new Promise<void>((r) => {
      open = r
    })
    const first = post(body())
    await new Promise((r) => setTimeout(r, 50))
    const second = await post(body())
    expect(second.status).toBe(429)
    open()
    gate = null
    expect((await first).status).toBe(200)
  })
})

describe("the daily budget and the missing key", () => {
  test("about 90 minutes a day, then 429; the next day starts again; a failure is not charged", async () => {
    let day = "2026-12-21T10:00:00Z"
    let fail = false
    const transcribe = async () => {
      if (fail) throw new Error("boom")
      return "ok"
    }
    const v = new Voice(
      () => transcribe,
      () => new Date(day),
    )
    for (let i = 0; i < DAILY_SECONDS / 300; i++) await v.handle(body({ seconds: 300 }))
    await expect(v.handle(body({ seconds: 5 }))).rejects.toThrow(/budget/)
    day = "2026-12-22T10:00:00Z"
    fail = true
    await expect(v.handle(body())).rejects.toThrow(/could not turn this into text/)
    fail = false
    expect(await v.handle(body({ seconds: 300 }))).toEqual({ text: "ok" })
  })

  test("without a key the route answers 503 with a clear message", async () => {
    const fixture = tempHub()
    const s = createServer(
      createHandler({
        hub: fixture.hub,
        viewerDir: tmp(),
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1:0",
      }),
    )
    await new Promise<void>((done) => s.listen(0, "127.0.0.1", done))
    const p = (s.address() as { port: number }).port
    const res = await fetch(`http://127.0.0.1:${p}/api/transcribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body()),
    })
    expect(res.status).toBe(503)
    expect(((await res.json()) as { error: string }).error).toContain("not set up")
    s.close()
    fixture.cleanup()
  })
})

describe("the key and the provider call", () => {
  test("the key comes from the environment first, then the config file; it is optional", () => {
    const dir = mkdtempSync(join(tmp(), "voice-cfg-"))
    writeFileSync(join(dir, "config.json"), JSON.stringify({ openaiApiKey: "from-file" }))
    expect(loadVoiceConfig(dir, {}).key).toBe("from-file")
    expect(loadVoiceConfig(dir, { OPENAI_API_KEY: "generic" }).key).toBe("generic")
    expect(
      loadVoiceConfig(dir, { OPENAI_API_KEY: "generic", THREADWRANGLER_OPENAI_API_KEY: "own" }).key,
    ).toBe("own")
    const elsewhere = join(dir, "other.json")
    writeFileSync(elsewhere, JSON.stringify({ openaiApiKey: "other" }))
    expect(loadVoiceConfig(dir, { THREADWRANGLER_CONFIG: elsewhere }).key).toBe("other")
    expect(loadVoiceConfig(join(dir, "missing"), {}).key).toBeNull()
    expect(loadVoiceConfig(dir, {}).model).toBe("gpt-transcribe")
    const languages = { THREADWRANGLER_TRANSCRIBE_LANGUAGES: "en, fr" }
    expect(loadVoiceConfig(dir, languages).languages).toEqual(["en", "fr"])
    expect(loadVoiceConfig(dir, {}).languages).toEqual([])
    rmSync(dir, { recursive: true, force: true })
  })

  test("uploads the file with the model, the language hint and the bearer key", async () => {
    let seen: { auth: string | null; form: FormData } | null = null
    const provider = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const c of req) chunks.push(c as Buffer)
      const form = await new Response(Buffer.concat(chunks), {
        headers: { "content-type": String(req.headers["content-type"]) },
      }).formData()
      seen = { auth: req.headers.authorization ?? null, form }
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ text: "hallo" }))
    })
    await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done))
    const base = `http://127.0.0.1:${(provider.address() as { port: number }).port}`
    const run = openAiTranscriber({
      key: "test-key",
      model: "gpt-transcribe",
      baseUrl: base,
      languages: ["en", "fr"],
    })
    expect(await run(new Uint8Array([1, 2, 3]), "audio/mp4", "mp4")).toBe("hallo")
    const got = seen as unknown as { auth: string | null; form: FormData }
    expect(got.auth).toBe("Bearer test-key")
    expect(got.form.get("model")).toBe("gpt-transcribe")
    expect(got.form.getAll("languages[]")).toEqual(["en", "fr"])
    expect((got.form.get("file") as File).name).toBe("recording.mp4")
    provider.close()
  })
})
