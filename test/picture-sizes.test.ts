import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// A PNG's header is all its size needs.
const png = (width: number, height: number) => {
  const bytes = Buffer.alloc(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
  bytes.write("IHDR", 12, "latin1")
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  return bytes.toString("base64")
}
const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><rect width="3" height="2"/></svg>',
).toString("base64")

let fixture: ReturnType<typeof tempHub>
let server: Server
let base: string
let shot = ""
let drawing = ""

beforeAll(async () => {
  fixture = tempHub()
  fixture.hub.create({ title: "Sizes", owner: null })
  shot = fixture.hub.putAsset("sizes", "shot.png", png(640, 480))
  drawing = fixture.hub.putAsset("sizes", "d.svg", SVG)
  fixture.hub.putBlock("sizes", "shot", `<Image asset="${shot}" alt="Shot" />`)
  fixture.hub.putBlock("sizes", "drawing", `![Drawing](${drawing})`)
  server = createServer(
    createHandler({
      hub: fixture.hub,
      viewerDir: fixture.root,
      allowed: allowedHosts("127.0.0.1"),
      publicUrl: "http://127.0.0.1",
    }),
  )
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

afterAll(() => {
  server.close()
  fixture.cleanup()
})

describe("stored pictures", () => {
  test("the page says each one's size before a client loads it", async () => {
    const page = (await (await fetch(`${base}/api/threads/sizes`)).json()) as { sizes: unknown }
    expect(page.sizes).toEqual({
      [shot]: { width: 640, height: 480 },
      [drawing]: { width: 30, height: 20 },
    })
  })

  test("a picture may be kept by the browser, since its name is its content", async () => {
    const res = await fetch(`${base}/api/threads/sizes/assets/${shot}`)
    expect(res.headers.get("cache-control")).toBe("private, max-age=31536000, immutable")
  })
})
