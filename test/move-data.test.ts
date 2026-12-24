import { afterEach, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { moveData } from "../scripts/move-data.ts"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"

const root = mkdtempSync(join(tmpdir(), "threadwrangler-move-"))
afterEach(() => rmSync(root, { recursive: true, force: true }))

const AT = "2026-12-01T10:00:00.000Z"
const HUB = "https://hub.example.com"

function put(path: string, value: unknown) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`)
}

const asked = {
  type: "response",
  id: "0000000001",
  at: AT,
  workstream: "search",
  batch: "b1",
  block: "plan",
  kind: "comment",
  text: "Which time zone?",
}
const followUp = { ...asked, id: "0000000003", thread: "0000000001", text: "Make it local." }
const answer = {
  type: "thread-reply",
  id: "0000000002",
  at: AT,
  block: "plan",
  thread: "0000000001",
  text: "UTC.",
}

test("an old data folder opens under the new names and is left as it was", () => {
  const old = join(root, "old")
  const dir = join(old, "search")
  const block = { id: "plan", kind: "markdown", createdAt: AT, updatedAt: AT, version: 1 }
  const page = {
    id: "search",
    title: "Search",
    state: "active",
    summary: `See [notes](/w/notes) and ${HUB}/w/search, not https://wiki.example.org/w/index.`,
    owner: "ses_example",
    createdBy: null,
    createdAt: AT,
    updatedAt: AT,
    revision: 1,
    blocks: [block],
  }
  put(join(dir, "page.json"), page)
  put(join(dir, "blocks", "plan.mdx"), "Read [the other one](/w/other).")
  const events = [asked, answer, followUp].map((e) => JSON.stringify(e)).join("\n")
  put(join(dir, "events.jsonl"), `${events}\n{"torn`)
  put(join(dir, "batches", "b1.json"), {
    id: "b1",
    workstream: "search",
    at: AT,
    state: "sent",
    responses: [asked, followUp],
  })
  put(join(old, "_requests", "r1.json"), { id: "r1", workstream: "search" })
  put(join(old, "push.json"), { salt: "s", tokens: [] })

  const target = join(root, "new")
  const done = moveData(old, target, [HUB])

  expect(done.threads).toBe(1)
  expect(existsSync(done.backup)).toBe(true)
  expect(done.unread).toEqual([join(target, "search", "events.jsonl")])
  expect(readFileSync(join(dir, "events.jsonl"), "utf8")).toContain('"thread-reply"')

  const hub = new Hub(new Store(target), async () => ({ delivered: true }), { holdMs: 0 })
  const view = hub.view("search")
  expect(view.thread.summary).toBe(
    `See [notes](/thread/notes) and ${HUB}/thread/search, not https://wiki.example.org/w/index.`,
  )
  const [shown] = view.blocks
  expect(shown?.comments[0]?.replies?.map((r) => [r.by, r.text])).toEqual([
    ["agent", "UTC."],
    ["user", "Make it local."],
  ])
  expect(readFileSync(join(target, "search", "blocks", "plan.mdx"), "utf8")).toContain(
    "(/thread/other)",
  )
  for (const file of ["search/batches/b1.json", "_requests/r1.json"]) {
    const moved = readFileSync(join(target, file), "utf8")
    expect(moved).toContain('"thread": "search"')
    expect(moved).not.toContain("workstream")
  }
})

test("it refuses to write over an existing folder", () => {
  mkdirSync(join(root, "a"), { recursive: true })
  mkdirSync(join(root, "b"), { recursive: true })
  expect(() => moveData(join(root, "a"), join(root, "b"))).toThrow("already exists")
})
