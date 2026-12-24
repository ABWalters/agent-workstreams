import { afterEach, describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { safeLine } from "../packages/mcp/src/tool-log.ts"
import { explain } from "../src/cli/explain.ts"
import { readToolCalls, toolLog } from "../src/store/tool-calls.ts"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which secret path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

const snapshot = (root: string) =>
  (readdirSync(root, { recursive: true }) as string[]).sort().map((name) => {
    const path = join(root, name)
    return statSync(path).isFile() ? `${name}:${readFileSync(path, "utf8")}` : name
  })

const call = {
  at: "2030-01-01T00:00:00.000Z",
  session: "ses_a",
  tool: "notify",
  thread: "why",
  argBytes: 10,
  resultBytes: 10,
  ok: false,
  text: "too long",
}

describe("explain", () => {
  test("says why, lists what happened, and writes nothing", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "Secret title", id: "why", owner: "root" })
    f.hub.putBlock("why", "q", ask)
    f.hub.putBlock("why", "other", "Some context.")
    submitSeen(f.hub, "why", [{ kind: "comment", block: "other", text: "secret words" }])
    await f.hub.flushHeld()
    f.hub.notify("why", "secret note")
    toolLog(f.root)(call)
    const before = snapshot(f.root)

    const out = explain("why", { env: { THREADWRANGLER_ROOT: f.root } })

    expect(out).toContain("why: Waiting on you")
    expect(out).toContain("open questions on: q")
    expect(out).toContain("answered by an agent write")
    expect(out).toContain("it waits on the user")
    expect(out).toContain("notify by ses_a, 10 B in, ERROR: too long")
    expect(out.toLowerCase()).not.toContain("secret")
    expect(snapshot(f.root)).toEqual(before)
  })
})

describe("the tool-call log", () => {
  test("rotates, keeping one older file", () => {
    const f = tempHub()
    cleanup = f.cleanup
    const log = toolLog(f.root, 1)

    for (const at of ["1", "2", "3"]) log({ ...call, at })

    expect(readToolCalls(f.root).map((c) => c.at)).toEqual(["2", "3"])
  })

  test("keeps names and drops what the caller wrote", () => {
    const args = { thread: "why", id: "q", mdx: "Some private line" }

    expect(safeLine('Block "q" in "why": bad tag near "Some private line"\nmore', args)).toBe(
      'Block "q" in "why": bad tag near …',
    )
    expect(safeLine('unknown "quoted page text"', args)).toBe("unknown …")
  })
})
