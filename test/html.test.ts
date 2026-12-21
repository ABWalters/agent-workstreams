import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { createServer, type Server } from "node:http"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import type { TreeNode } from "../src/shared/types.ts"
import { tempHub } from "./support.ts"

let server: Server
let cleanup: () => void
let fixture: ReturnType<typeof tempHub>
let base: string

beforeAll(async () => {
  fixture = tempHub()
  cleanup = fixture.cleanup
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
})

afterAll(() => {
  server.close()
  cleanup()
})

// The asset name the page's <Html> element points at.
function htmlFile(workstream: string, block: string): string {
  const find = (node: TreeNode): string | undefined => {
    if (node.name === "Html") return node.attributes?.find((a) => a.name === "file")?.value ?? ""
    for (const child of node.children ?? []) {
      const hit = find(child)
      if (hit) return hit
    }
    return undefined
  }
  const found = find(fixture.hub.block(workstream, block).tree)
  if (!found) throw new Error("no Html element")
  return found
}

describe("Html blocks", () => {
  test("an inline body is stored as an asset and served under the strict CSP", async () => {
    fixture.hub.create({ title: "Card preview", owner: null })
    fixture.hub.putBlock(
      "card-preview",
      "card",
      '<Html height="300"><div class="card">Question for you</div></Html>',
    )
    const name = htmlFile("card-preview", "card")
    expect(name).toMatch(/^[a-f0-9]{12}\.html$/)

    const res = await fetch(`${base}/api/workstreams/card-preview/assets/${name}`)
    expect(res.status).toBe(200)
    expect(res.headers.get("content-type")).toContain("text/html")
    expect(res.headers.get("content-security-policy")).toBe(
      "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; sandbox allow-scripts",
    )
    const body = await res.text()
    expect(body).toContain('<div class="card">Question for you</div>')
    expect(body).toContain("statusHubHeight")
  })

  test("a body over 1 MB is refused and the page is unchanged", () => {
    fixture.hub.create({ title: "Too big", owner: null })
    const huge = `<Html>${"x".repeat(1024 * 1024 + 1)}</Html>`
    expect(() => fixture.hub.putBlock("too-big", "huge", huge)).toThrow(/over 1 MB/)
    expect(fixture.hub.view("too-big").blocks).toHaveLength(0)
  })

  test("height outside 40 to 2000 is rejected", () => {
    fixture.hub.create({ title: "Tall", owner: null })
    expect(() => fixture.hub.putBlock("tall", "x", '<Html height="5000">a</Html>')).toThrow()
  })
})
