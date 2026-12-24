import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHandler } from "../src/http/app.ts"
import { ASSET_CSP, allowedHosts } from "../src/http/security.ts"
import { tempHub } from "./support.ts"

// `file=` on an Image or Html: the hub reads the real file, checks its bytes against its extension,
// and only reads from the home and temp folders.
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("not really pixels"),
])
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`

let fixture: ReturnType<typeof tempHub>
let dir: string

beforeAll(() => {
  fixture = tempHub()
  fixture.hub.create({ title: "Files", owner: null })
  dir = mkdtempSync(join(tmpdir(), "threadwrangler-files-"))
})

afterAll(() => {
  fixture.cleanup()
  rmSync(dir, { recursive: true, force: true })
})

// Puts an Image of `file` on the page; returns the error message, or null when it was accepted.
function imageError(file: string): string | null {
  try {
    fixture.hub.putBlock(
      "files",
      `img-${Math.random().toString(36).slice(2, 8)}`,
      `<Image file="${file}" alt="x" />`,
    )
    return null
  } catch (error) {
    return (error as Error).message
  }
}

describe("file= is read by what the file is", () => {
  test("a real PNG is accepted and stored under its content hash", () => {
    const path = join(dir, "shot.png")
    writeFileSync(path, PNG)
    expect(imageError(path)).toBeNull()
    expect(readdirSync(join(fixture.root, "files", "assets")).some((n) => n.endsWith(".png"))).toBe(
      true,
    )
  })

  test("a text file renamed .png is rejected", () => {
    const path = join(dir, "notes.png")
    writeFileSync(path, "api_key=not-an-image\n")
    expect(imageError(path)).toMatch(/is not a real PNG file/)
  })

  test("a symlink named .png that points at a text file is rejected", () => {
    const target = join(dir, "secret.txt")
    writeFileSync(target, "private text\n")
    const link = join(dir, "linked.png")
    symlinkSync(target, link)
    expect(imageError(link)).toMatch(/points at a file that is not \.png/)
  })

  test("a symlink named .html that points at another text file is rejected", () => {
    const target = join(dir, "notes.txt")
    writeFileSync(target, "<p>not published</p>\n")
    const link = join(dir, "page.html")
    symlinkSync(target, link)
    expect(imageError(link)).toMatch(/points at a file that is not \.html/)
  })

  test("a symlink to a real PNG is accepted, because its target is checked", () => {
    const target = join(dir, "real.png")
    writeFileSync(target, PNG)
    const link = join(dir, "alias.png")
    symlinkSync(target, link)
    expect(imageError(link)).toBeNull()
  })

  test("a symlink that resolves outside the home and temp folders is refused", () => {
    if (!existsSync("/etc/passwd")) return
    const link = join(dir, "passwd.html")
    symlinkSync("/etc/passwd", link)
    expect(imageError(link)).toMatch(
      /outside your home and temp folders|points at a file that is not/,
    )
  })

  test("an SVG with script is still refused, and a real SVG is accepted", () => {
    const bad = join(dir, "bad.svg")
    writeFileSync(bad, `<svg onload="alert(1)"><rect/></svg>`)
    expect(imageError(bad)).toMatch(/event handler onload on <svg> is not allowed/)
    const good = join(dir, "good.svg")
    writeFileSync(good, SVG)
    expect(imageError(good)).toBeNull()
  })

  test("an HTML file must contain markup, not just text", () => {
    const plain = join(dir, "plain.html")
    writeFileSync(plain, "just words, no markup")
    expect(imageError(plain)).toMatch(/is not a real HTML file/)
  })
})

describe("served assets carry a CSP", () => {
  let server: Server
  let base: string

  beforeAll(async () => {
    server = createServer(
      createHandler({
        hub: fixture.hub,
        viewerDir: dir,
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1",
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })

  afterAll(() => server.close())

  test("an SVG asset is served as an image with no script and no sub-resources", async () => {
    const path = join(dir, "served.svg")
    writeFileSync(path, SVG)
    fixture.hub.putBlock("files", "served", `<Image file="${path}" alt="served" />`)
    const name = /file="([a-f0-9]{12}\.svg)"/.exec(
      fixture.hub.getPage("files").blocks.at(-1)?.mdx ?? "",
    )?.[1]
    expect(name).toBeDefined()
    const res = await fetch(`${base}/api/threads/files/assets/${name}`)
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toBe("image/svg+xml")
    expect(res.headers.get("content-security-policy")).toBe(ASSET_CSP)
    expect(res.headers.get("x-content-type-options")).toBe("nosniff")
  })
})
