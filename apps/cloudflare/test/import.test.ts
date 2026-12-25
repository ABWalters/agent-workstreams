// Bringing threads over from another hub, as the /import page does it.
import { createHash } from "node:crypto"
import type { ThreadRecord } from "@threadwrangler/rules"
import { expect, test } from "vitest"
import { browser, ORIGIN, post, signIn } from "./support.ts"

const at = "2030-01-01T00:00:00.000Z"
const ref = { id: "note", kind: "text", createdAt: at, updatedAt: at, version: 1 }
const record: ThreadRecord = {
  page: {
    id: "moved",
    title: "An invented thread",
    state: "waiting",
    summary: "",
    owner: "ses_old",
    createdBy: "ses_old",
    holder: { session: "ses_old", until: "2099-01-01T00:00:00.000Z" },
    createdAt: at,
    updatedAt: at,
    blocks: [ref],
  },
  sources: { note: "Invented context." },
  archives: [],
  events: [{ type: "notification", id: "n1", at, text: "Invented note" }],
  batches: [
    {
      id: "batch-1",
      thread: "moved",
      seq: 1,
      at,
      holdUntil: at,
      state: "held",
      items: 0,
      prompt: "",
      wake: null,
      responses: [],
    },
  ],
  reads: null,
}
// The smallest thing the hub takes for a PNG.
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const name = `${createHash("sha256").update(png).digest("hex").slice(0, 12)}.png`
const asset = { thread: "moved", name, base64: png.toString("base64") }

test("a dry run writes nothing, an import is whole, and a second run changes nothing", async () => {
  const { go } = await signIn()
  const send = async (what: string, body: unknown) =>
    (await go(`/api/import/${what}`, post(body))).json()

  expect((await go("/import")).status).toBe(200)
  expect(await send("thread", { record })).toEqual({ outcome: "would import" })
  expect(await (await go("/api/threads")).json()).toEqual([])

  expect(await send("thread", { record, dry: false })).toEqual({ outcome: "imported" })
  expect(await send("asset", asset)).toEqual({ added: true })
  expect(await send("thread", { record, dry: false })).toEqual({ outcome: "already there" })
  expect(await send("asset", asset)).toEqual({ added: false })

  const view = await (await go("/api/threads/moved")).json()
  expect(view).toMatchObject({
    thread: { owner: null, createdBy: null, state: "waiting" },
    holder: null,
    undelivered: ["batch-1"],
    notes: [{ text: "Invented note" }],
    blocks: [{ id: "note" }],
  })
  const served = await go(`/api/threads/moved/assets/${name}`)
  expect(new Uint8Array(await served.arrayBuffer())).toEqual(new Uint8Array(png))

  const other = { ...record, page: { ...record.page, createdAt: "2031-01-01T00:00:00.000Z" } }
  expect(await send("thread", { record: other, dry: false })).toEqual({ outcome: "taken" })
})

test("finished threads and pictures that are not what they say are refused", async () => {
  const { go } = await signIn()
  const done = { ...record, page: { ...record.page, id: "done", state: "finished" } }
  expect((await go("/api/import/thread", post({ record: done, dry: false }))).status).toBe(400)
  await go("/api/import/thread", post({ record, dry: false }))
  const wrong = { ...asset, name: "000000000000.png" }
  expect((await go("/api/import/asset", post(wrong))).status).toBe(400)
})

test("only the signed-in owner, from the hub's own pages", async () => {
  const body = post({ record, dry: false })
  expect((await browser()("/api/import/thread", body)).status).toBe(401)
  const page = await browser()("/import")
  expect([page.status, page.headers.get("location")]).toEqual([302, `${ORIGIN}/login`])
  const { go } = await signIn()
  const foreign = { ...body, headers: { ...body.headers, origin: "https://evil.example" } }
  expect((await go("/api/import/thread", foreign)).status).toBe(403)
})
