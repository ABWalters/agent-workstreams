import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { join } from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// put_asset: an agent uploads a picture as base64, and the block names it with Image asset=. The
// upload gets the same checks as file=: the bytes must be the type the name gives, an SVG is made
// canonical, and the size is capped.
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("pixels"),
])
const b64 = (bytes: Buffer) => bytes.toString("base64")

let fixture: ReturnType<typeof tempHub>
let server: Server
let client: Client
const assetsDir = () => join(fixture.root, "uploads", "assets")
const FILE_TYPE = "shot.png"

beforeAll(async () => {
  fixture = tempHub()
  fixture.hub.create({ title: "Uploads", owner: null })
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: "/nonexistent",
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1",
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  const port = (server.address() as { port: number }).port
  client = new Client({ name: "test-agent", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)))
})

afterAll(() => {
  void client.close()
  server.close()
  fixture.cleanup()
})

describe("put_asset stores a checked picture", () => {
  test("a real PNG is stored under its content hash and the same bytes give the same name", () => {
    const name = fixture.hub.putAsset("uploads", FILE_TYPE, b64(PNG))
    expect(name).toMatch(/^[a-f0-9]{12}\.png$/)
    expect(existsSync(join(assetsDir(), name))).toBe(true)
    expect(fixture.hub.putAsset("uploads", FILE_TYPE, b64(PNG))).toBe(name)
  })

  test("the uploaded name is what an Image asset= block shows", () => {
    const name = fixture.hub.putAsset("uploads", "again.png", b64(PNG))
    fixture.hub.putBlock("uploads", "shot", `<Image asset="${name}" alt="The screen" />`)
    const block = fixture.hub.getPage("uploads").blocks.find((b) => b.id === "shot")
    expect(block).toBeDefined()
    expect(fixture.hub.assetPath("uploads", name)).toBe(join(assetsDir(), name))
  })

  test("an asset= name that was never uploaded to this workstream is refused", () => {
    expect(() =>
      fixture.hub.putBlock("uploads", "missing", `<Image asset="0123456789ab.png" alt="x" />`),
    ).toThrow(/no uploaded image "0123456789ab.png" in uploads; upload it with put_asset first/)
  })

  test("whitespace in the base64 (line-wrapped output) is accepted", () => {
    const wrapped = b64(PNG).replace(/(.{8})/g, "$1\n")
    expect(() => fixture.hub.putAsset("uploads", "wrapped.png", wrapped)).not.toThrow()
  })

  test("invalid base64 is refused", () => {
    expect(() => fixture.hub.putAsset("uploads", FILE_TYPE, "%%%%")).toThrow(/not valid base64/)
    expect(() => fixture.hub.putAsset("uploads", FILE_TYPE, "AAA")).toThrow(/not valid base64/)
  })

  test("only picture types, plain names, and real picture bytes", () => {
    expect(() => fixture.hub.putAsset("uploads", "page.html", b64(PNG))).toThrow(
      /must end in png, jpg, gif, webp or svg/,
    )
    expect(() => fixture.hub.putAsset("uploads", "../escape.png", b64(PNG))).toThrow(
      /plain file name/,
    )
    expect(() =>
      fixture.hub.putAsset("uploads", "notes.png", b64(Buffer.from("api_key=secret\n"))),
    ).toThrow(/is not a real PNG file/)
  })

  test("a workstream that does not exist is refused", () => {
    expect(() => fixture.hub.putAsset("nope", FILE_TYPE, b64(PNG))).toThrow(/no workstream/)
  })

  test("more than 5 MB is refused before it is decoded", () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1, 1)
    expect(() => fixture.hub.putAsset("uploads", "big.png", b64(big))).toThrow(/over 5 MB/)
  })
})

describe("an uploaded SVG is canonical, and a hostile one is refused", () => {
  test("a hostile SVG upload is refused with the element or attribute named", () => {
    const hostile = Buffer.from(`<svg viewBox="0 0 1 1"><rect onload="x()"/></svg>`)
    expect(() => fixture.hub.putAsset("uploads", "bad.svg", b64(hostile))).toThrow(
      /event handler onload/,
    )
    const beacon = Buffer.from(`<svg viewBox="0 0 1 1"><image href="https://t.example/p"/></svg>`)
    expect(() => fixture.hub.putAsset("uploads", "beacon.svg", b64(beacon))).toThrow(
      /<image> is not allowed/,
    )
  })

  test("a good SVG is stored in its canonical form, not as sent", () => {
    const sent = `<?xml version="1.0"?>\n<svg viewBox='0 0 1 1'>  <rect width='1' height='1'/>\n</svg>`
    const name = fixture.hub.putAsset("uploads", "dot.svg", b64(Buffer.from(sent)))
    const stored = readFileSync(join(assetsDir(), name), "utf8")
    expect(stored).toBe(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`,
    )
  })
})

describe("the put_asset tool, over MCP", () => {
  test("the tool stores the picture and returns the name to use in Image asset=", async () => {
    await client.callTool({
      name: "create_workstream",
      arguments: { title: "Tool uploads" },
      _meta: { "ai.opencode/sessionID": "ses_owner_test" },
    })
    const result = await client.callTool({
      name: "put_asset",
      arguments: { workstream: "tool-uploads", name: "tool.png", base64: b64(PNG) },
      _meta: { "ai.opencode/sessionID": "ses_owner_test" },
    })
    const text = (result.content as { text: string }[])[0]?.text ?? ""
    expect(result.isError).toBeFalsy()
    expect(text).toMatch(/Stored tool\.png in tool-uploads as [a-f0-9]{12}\.png/)
    expect(readdirSync(join(fixture.root, "tool-uploads", "assets")).length).toBe(1)
  })

  test("a refused upload comes back as an error the agent can read", async () => {
    const result = await client.callTool({
      name: "put_asset",
      arguments: { workstream: "tool-uploads", name: "x.html", base64: b64(PNG) },
      _meta: { "ai.opencode/sessionID": "ses_owner_test" },
    })
    expect(result.isError).toBe(true)
    expect((result.content as { text: string }[])[0]?.text).toMatch(/must end in png/)
  })
})
