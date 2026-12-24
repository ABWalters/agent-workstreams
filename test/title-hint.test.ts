import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import { Store } from "../src/store/store.ts"

// A fake clock drives the day gap; each test gets its own store root.
const DAY = 24 * 60 * 60 * 1000
const START = Date.parse("2026-12-24T09:00:00Z")
const TEXT = "This thread has changed a lot since it was titled. Rename it, or start a new one?"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "threadwrangler-title-"))
  cleanup = () => rmSync(root, { recursive: true, force: true })
  const clock = { at: START }
  const wake = async () => ({ delivered: true })
  const open = () =>
    new Hub(new Store(root), wake, { holdMs: 60_000, now: () => new Date(clock.at) })
  const state = { hub: open() }
  state.hub.create({ title: "Billing: rate limits", id: "billing", owner: null })
  return {
    clock,
    get hub() {
      return state.hub
    },
    restart: () => {
      state.hub = open()
    },
  }
}

// An agent write, then the check that the server runs after it.
const write = (f: ReturnType<typeof fixture>, block: string, mdx: string) => {
  f.hub.putBlock("billing", block, mdx)
  return f.hub.titleHint("billing")
}

// Puts a block and takes it off the page: one removal.
const remove = (f: ReturnType<typeof fixture>, n: number) => {
  f.hub.putBlock("billing", `note-${n}`, `Note ${n}.`)
  f.hub.removeBlock("billing", `note-${n}`)
  return f.hub.titleHint("billing")
}

// A question the user answered, settled by the agent's write: one answered decision.
const settle = (f: ReturnType<typeof fixture>, n: number) =>
  write(
    f,
    `decided-${n}`,
    `<Decision question="Tokens ${n}?" by="you" at="2026-12-21T14:40" actedOn="https://example.com/pr/${n}">Use the v2 tokens</Decision>`,
  )

const hintAfter = (f: ReturnType<typeof fixture>, n: number, fn: (i: number) => string) => {
  let last = ""
  for (let i = 0; i < n; i++) last = fn(i)
  return last
}

describe("title hint", () => {
  test("a new thread gets no hint", () => {
    const f = fixture()
    expect(write(f, "progress", "Started.")).toBe("")
  })

  test("status updates never count", () => {
    const f = fixture()
    for (let i = 0; i < 40; i++) {
      f.hub.putBlock("billing", "progress", `Step ${i} of the work.`)
      f.hub.notify("billing", `Progress note ${i}.`)
    }
    expect(f.hub.titleHint("billing")).toBe("")
  })

  test("five answered decisions give one hint, then the count restarts", () => {
    const f = fixture()
    expect(hintAfter(f, 4, (i) => settle(f, i))).toBe("")
    expect(settle(f, 4)).toBe(TEXT)
    expect(write(f, "after", "Carrying on.")).toBe("")
  })

  test("twenty removed blocks give a hint", () => {
    const f = fixture()
    for (let i = 0; i < 19; i++) expect(remove(f, i)).toBe("")
    expect(remove(f, 19)).toBe(TEXT)
  })

  test("the next hint needs as much change again and a day to have passed", () => {
    const f = fixture()
    for (let i = 0; i < 20; i++) remove(f, i)
    // Same day: the change is there again, but the day gap is not over.
    for (let i = 20; i < 40; i++) expect(remove(f, i)).toBe("")
    f.clock.at = START + DAY - 1
    expect(write(f, "tick", "Tick.")).toBe("")
    f.clock.at = START + DAY
    expect(write(f, "tick", "Tick.")).toBe(TEXT)
  })

  test("a second hint needs as much change again, and no third hint comes", () => {
    const f = fixture()
    for (let i = 0; i < 20; i++) remove(f, i)
    f.clock.at = START + DAY
    for (let i = 20; i < 39; i++) remove(f, i)
    expect(remove(f, 39)).toBe(TEXT)
    f.clock.at = START + 2 * DAY
    expect(hintAfter(f, 25, (i) => remove(f, 100 + i))).toBe("")
  })

  test("renaming resets the count and the limit", () => {
    const f = fixture()
    for (let i = 0; i < 20; i++) remove(f, i)
    f.clock.at = START + DAY
    for (let i = 20; i < 40; i++) remove(f, i)
    f.clock.at = START + 2 * DAY
    f.hub.rename("billing", { title: "Billing: retry policy" })
    // The count starts again, so the next hint is not due until twenty more removals.
    for (let i = 40; i < 59; i++) expect(remove(f, i)).toBe("")
    expect(remove(f, 59)).toBe(TEXT)
  })

  test("renaming drops a count that is not yet a hint", () => {
    const f = fixture()
    for (let i = 0; i < 19; i++) remove(f, i)
    f.hub.rename("billing", { title: "Billing: retry policy" })
    expect(remove(f, 19)).toBe("")
  })

  test("renaming to the same title keeps the count", () => {
    const f = fixture()
    for (let i = 0; i < 19; i++) remove(f, i)
    f.hub.rename("billing", { title: "Billing: rate limits" })
    expect(remove(f, 19)).toBe(TEXT)
  })

  test("the count survives a restart", () => {
    const f = fixture()
    for (let i = 0; i < 19; i++) remove(f, i)
    f.restart()
    expect(remove(f, 19)).toBe(TEXT)
  })
})
