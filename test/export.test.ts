import { afterEach, expect, test } from "bun:test"
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { exportCommand, exportThreads } from "../src/cli/export.ts"
import { tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const snapshot = (root: string) =>
  (readdirSync(root, { recursive: true }) as string[]).sort().map((name) => {
    const path = join(root, name)
    return statSync(path).isFile() ? `${name}:${readFileSync(path, "base64")}` : name
  })

test("counts and writes the unfinished threads, and only reads the data", () => {
  const f = tempHub()
  const out = mkdtempSync(join(tmpdir(), "export-"))
  cleanup = () => {
    f.cleanup()
    rmSync(out, { recursive: true, force: true })
  }
  f.hub.create({ title: "Open", id: "open", owner: "ses_a" })
  f.hub.putBlock("open", "note", "Some context.")
  f.hub.markRead("open", { action: "open" })
  f.hub.create({ title: "Done", id: "done", owner: null })
  f.hub.finish("done")
  const env = { THREADWRANGLER_ROOT: f.root }
  const before = snapshot(f.root)

  expect(exportCommand([], env)).toContain("1 unfinished threads")
  const file = join(out, "threads.json")
  exportCommand(["--out", file], env)

  const { threads } = JSON.parse(readFileSync(file, "utf8"))
  expect(threads.map((t: { record: { sources: object } }) => t.record.sources)).toEqual([
    { note: "Some context." },
  ])
  expect(Object.keys(threads[0].record.reads.blocks)).toEqual(["note"])
  expect(statSync(file).mode & 0o777).toBe(0o600)
  expect(exportThreads(env).counts).toMatchObject({ finishedOrArchived: 1, owned: 1 })
  expect(() => exportCommand(["--out", file], env)).toThrow()
  expect(() => exportCommand(["--out", join(f.root, "x.json")], env)).toThrow()
  expect(snapshot(f.root)).toEqual(before)
})
