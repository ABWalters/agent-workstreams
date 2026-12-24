import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { BatchError } from "@threadwrangler/rules"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { requestPrompt } from "../src/hub/requests.ts"
import { tempHub } from "./support.ts"

// Pictures on what the user sends: a reply, a comment, an answer or a new request. The viewer uploads
// each one as a hub asset first, then names it in the item; the agent reads it with get_asset.
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("pixels")])
const b64 = (bytes: Buffer) => bytes.toString("base64")

let fixture: ReturnType<typeof tempHub>
let server: Server
let base = ""
let client: Client

const post = (path: string, body: unknown) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })

beforeAll(async () => {
  fixture = tempHub()
  fixture.hub.create({ title: "Pictures", owner: null })
  fixture.hub.putBlock("pictures", "intro", "Hello")
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: "/nonexistent",
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1",
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  client = new Client({ name: "test-agent", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)))
})

afterAll(() => {
  void client.close()
  server.close()
  fixture.cleanup()
})

async function upload(path: string): Promise<string> {
  const res = await post(path, { name: "photo.jpg", base64: b64(JPEG) })
  expect(res.status).toBe(201)
  return ((await res.json()) as { asset: string }).asset
}

describe("a reply with pictures", () => {
  test("the batch stores the asset names and the wake text says how to read them", async () => {
    const asset = await upload("/api/threads/pictures/assets")
    expect(asset).toMatch(/^[a-f0-9]{12}\.jpg$/)
    const batch = fixture.hub.submitBatch("pictures", [
      { kind: "reply", text: "See this", images: [asset] },
    ])
    expect(batch.responses[0]?.images).toEqual([asset])
    expect(batch.prompt).toContain(asset)
    expect(batch.prompt).toContain("get_asset")
    // The page's events (what get_responses returns once the hold is over) carry the names.
    expect(JSON.stringify(fixture.hub.view("pictures").events)).toContain(asset)
  })

  test("a picture alone is a reply, and so is one on a comment", async () => {
    const asset = await upload("/api/threads/pictures/assets")
    const batch = fixture.hub.submitBatch("pictures", [
      { kind: "reply", images: [asset] },
      { kind: "comment", block: "intro", images: [asset] },
    ])
    expect(batch.responses.map((r) => r.images)).toEqual([[asset], [asset]])
  })

  test("a name that was never uploaded rejects the whole batch", () => {
    const missing = "0123456789ab.jpg"
    const send = () =>
      fixture.hub.submitBatch("pictures", [
        { kind: "reply", text: "ok" },
        { kind: "reply", text: "x", images: [missing] },
      ])
    expect(send).toThrow(BatchError)
    try {
      send()
    } catch (error) {
      expect((error as BatchError).items).toEqual([
        { index: 1, error: expect.stringContaining("was not uploaded") },
      ])
    }
  })

  test("more than four pictures, or a path instead of a name, are refused", () => {
    const names = ["a", "b", "c", "d", "e"].map((c) => `${c.repeat(12)}.jpg`)
    expect(() => fixture.hub.submitBatch("pictures", [{ kind: "reply", images: names }])).toThrow(
      BatchError,
    )
    expect(() =>
      fixture.hub.submitBatch("pictures", [{ kind: "reply", images: ["../../etc/passwd"] }]),
    ).toThrow(BatchError)
  })

  test("the upload route checks the bytes: text renamed .jpg is refused", async () => {
    const res = await post("/api/threads/pictures/assets", {
      name: "photo.jpg",
      base64: Buffer.from("not a picture").toString("base64"),
    })
    expect(res.status).toBe(400)
  })

  test("get_asset returns the picture itself", async () => {
    const asset = await upload("/api/threads/pictures/assets")
    const result = await client.callTool({
      name: "get_asset",
      arguments: { thread: "pictures", asset },
    })
    const image = (result.content as { type: string; data?: string; mimeType?: string }[]).find(
      (c) => c.type === "image",
    )
    expect(image?.mimeType).toBe("image/jpeg")
    expect(Buffer.from(image?.data ?? "", "base64").equals(JPEG)).toBe(true)
  })
})

describe("a new request with pictures", () => {
  test("uploads wait with the request, are served back, and reach the agent by request id", async () => {
    const asset = await upload("/api/uploads")
    const served = await fetch(`${base}/api/uploads/${asset}`)
    expect(served.status).toBe(200)
    expect(served.headers.get("content-type")).toBe("image/jpeg")

    const prompt = requestPrompt({
      id: "req_1",
      at: "",
      holdUntil: "",
      state: "held",
      to: "ses_x",
      subject: "",
      text: "",
      images: [asset],
      wake: null,
    })
    expect(prompt).toContain(asset)
    expect(prompt).toContain('get_asset(request "req_1"')

    const result = await client.callTool({
      name: "get_asset",
      arguments: { request: "req_1", asset },
    })
    expect((result.content as { type: string }[]).some((c) => c.type === "image")).toBe(true)
  })

  test("a request cannot name a picture that was not uploaded", async () => {
    const res = await post("/api/requests", {
      to: "ses_x",
      text: "hi",
      images: ["0123456789ab.jpg"],
    })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toContain("was not uploaded")
  })
})
