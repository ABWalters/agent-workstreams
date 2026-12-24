import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { anchorLabel, validAnchor } from "@threadwrangler/contract"
import { diffModel, patchText } from "@threadwrangler/pages/code-model"
import { describeBlock } from "@threadwrangler/pages/mdx"
import { Window } from "happy-dom"
import { tempHub } from "./support.ts"

const win = new Window({ url: "http://hub.test/thread/ws" })
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  Node: win.Node,
  location: win.location,
})
Object.assign(globalThis, { EventSource: undefined })

const DIFF = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@
 const a = 1
-const b = 2
+const b = 3
 export { a, b }
diff --git a/pnpm-lock.yaml b/pnpm-lock.yaml
--- a/pnpm-lock.yaml
+++ b/pnpm-lock.yaml
@@ -1 +1 @@
-x: 1
+x: 2
`
const fence = (lang: string, body: string) => `\`\`\`${lang}\n${body}\n\`\`\``
const fail = (mdx: string) => {
  try {
    describeBlock("b", mdx)
  } catch (e) {
    return (e as Error).message
  }
  return ""
}

describe("code fences", () => {
  test("store tokens, title, start and highlighted lines", () => {
    const { tree } = describeBlock(
      "b",
      fence('ts title="src/a.ts" start=10 hl=11,12-13', "const x = 1\n// note\nreturn x\nend"),
    )
    const node = tree.children?.[0] as never as Record<string, unknown>
    expect(node.type).toBe("codeBlock")
    expect(node).toMatchObject({ n: 1, lang: "ts", title: "src/a.ts", start: 10 })
    expect(node.hl).toEqual([11, 12, 13])
    const lines = node.lines as unknown[][]
    expect(lines).toHaveLength(4)
    expect(lines[0]).toContainEqual(["kw", "const"])
  })

  test("an unknown language is plain text, not an error", () => {
    expect(fail(fence("klingon", "qapla"))).toBe("")
  })

  test("a bad option is rejected with its line", () => {
    expect(fail(`intro\n\n${fence("ts colour=red", "x")}`)).toContain(
      'line 3: a code fence has no option "colour"',
    )
    expect(fail(fence("ts start=abc", "x"))).toContain("start=")
    expect(fail(fence("ts hl=a", "x"))).toContain("hl=")
    expect(fail(fence("ts loose", "x"))).toContain("key=value")
  })

  test("fences are numbered in order across code and diffs", () => {
    const { tree } = describeBlock(
      "b",
      `${fence("ts", "a")}\n\n${fence("diff", DIFF)}\n\n${fence("sh", "ls")}`,
    )
    expect(tree.children?.map((c) => c.n)).toEqual([1, 2, 3])
  })
})

describe("diff fences", () => {
  test("parse into files with line numbers and highlighted rows", () => {
    const { tree } = describeBlock("b", fence('diff title="PR #12"', DIFF))
    const node = tree.children?.[0] as never as {
      title: string
      files: {
        path: string
        adds: number
        dels: number
        hunks: { rows: { k: string; o?: number; n?: number }[] }[]
      }[]
    }
    expect(node.title).toBe("PR #12")
    expect(node.files.map((f) => [f.path, f.adds, f.dels])).toEqual([
      ["src/a.ts", 1, 1],
      ["pnpm-lock.yaml", 1, 1],
    ])
    expect(node.files[0]?.hunks[0]?.rows.map((r) => [r.k, r.o, r.n])).toEqual([
      ["c", 1, 1],
      ["d", 2, undefined],
      ["a", undefined, 2],
      ["c", 3, 3],
    ])
  })

  test("a diff with no hunk, or counts that do not match, is rejected at its line", () => {
    expect(fail(fence("diff", "just words"))).toContain("line")
    const short = DIFF.replace("@@ -1,3 +1,3 @@", "@@ -1,4 +1,3 @@")
    expect(fail(fence("diff", short))).toContain("hunk has 3 old and 3 new lines")
  })

  test("script in a diff line stays text", async () => {
    const { Blocks } = await import("../src/ui/render/Tree.tsx")
    const { render } = await import("solid-js/web")
    const evil = DIFF.replace("const b = 3", "<script>alert(1)</script><img onerror=x>")
    const { tree } = describeBlock(
      "b",
      fence("diff", evil) + fence("html", "<script>alert(2)</script>"),
    )
    const box = win.document.createElement("div")
    win.document.body.appendChild(box)
    const ctx = { thread: "ws", block: { id: "b" }, actions: {}, assetUrl: (n: string) => n }
    render(() => <Blocks node={tree} ctx={ctx as never} />, box as unknown as Element)
    expect(box.querySelector("script")).toBeNull()
    expect(box.querySelector("img")).toBeNull()
    expect(box.textContent).toContain("<script>alert(1)</script>")
  })

  test("a lock file starts folded; a commented file starts open", async () => {
    const { Blocks } = await import("../src/ui/render/Tree.tsx")
    const { render } = await import("solid-js/web")
    const { tree } = describeBlock("b", fence("diff", DIFF))
    const draw = (commented: string[]) => {
      const box = win.document.createElement("div")
      win.document.body.appendChild(box)
      const lines = { commented: () => new Set(commented), comment: () => {} }
      const ctx = {
        thread: "ws",
        block: { id: "b" },
        actions: {},
        assetUrl: (n: string) => n,
        lines,
      }
      render(() => <Blocks node={tree} ctx={ctx as never} />, box as unknown as Element)
      return [...box.querySelectorAll(".diff-file")].map((f) => f.hasAttribute("data-open"))
    }
    expect(draw([])).toEqual([true, false])
    expect(draw(["diff:1:pnpm-lock.yaml:2"])).toEqual([true, true])
  })

  test("a line number opens a comment on that line's anchor", async () => {
    const { Blocks } = await import("../src/ui/render/Tree.tsx")
    const { render } = await import("solid-js/web")
    const { tree } = describeBlock("b", fence("ts start=5", "one\ntwo"))
    const box = win.document.createElement("div")
    win.document.body.appendChild(box)
    const got: string[][] = []
    const lines = {
      commented: () => new Set<string>(),
      comment: (a: string, q: string) => got.push([a, q]),
    }
    const ctx = {
      thread: "ws",
      block: { id: "b" },
      actions: {},
      assetUrl: (n: string) => n,
      lines,
    }
    render(() => <Blocks node={tree} ctx={ctx as never} />, box as unknown as Element)
    ;(box.querySelectorAll(".code-n")[1] as unknown as HTMLElement).click()
    expect(got).toEqual([["code:1:6", "two"]])
  })
})

describe("anchors", () => {
  test("shape check and label", () => {
    expect(validAnchor("code:1:34")).toBe(true)
    expect(validAnchor("code:1:3-9")).toBe(true)
    expect(validAnchor("diff:2:src/a.ts:-7")).toBe(true)
    expect(validAnchor("diff:2:src/a.ts:@1")).toBe(true)
    expect(validAnchor("diff:2:src/a.ts")).toBe(true)
    expect(validAnchor("line 3")).toBe(false)
    expect(validAnchor("code:x:1")).toBe(false)
    expect(anchorLabel("diff:1:src/a.ts:-7")).toBe("diff 1 src/a.ts old line 7")
    expect(anchorLabel("diff:1:src/a.ts:12")).toBe("diff 1 src/a.ts new line 12")
    expect(anchorLabel("code:2:5")).toBe("code 2 line 5")
  })

  test("a comment keeps its anchor through the batch, the comment and get_responses", async () => {
    const f = tempHub()
    try {
      f.hub.create({ title: "Anchors", owner: null })
      f.hub.putBlock("anchors", "code", fence("ts", "return x"))
      f.hub.submitBatch("anchors", [
        { kind: "comment", block: "code", quote: "return x", anchor: "code:1:1", text: "why?" },
      ])
      await f.hub.flushHeld()
      const sent = f.hub.responses({ thread: "anchors" }).responses[0]
      expect(sent?.anchor).toBe("code:1:1")
      expect(f.hub.view("anchors").blocks[0]?.comments[0]?.anchor).toBe("code:1:1")
      expect(() =>
        f.hub.submitBatch("anchors", [
          { kind: "comment", block: "code", anchor: "nope", text: "x" },
        ]),
      ).toThrow()
    } finally {
      f.cleanup()
    }
  })
})

describe("<Diff file=>", () => {
  let dir: string
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "threadwrangler-diff-"))
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  test("a diff file over the block cap is imported as an asset and numbered", () => {
    const f = tempHub()
    try {
      const big = DIFF.replace(
        " export { a, b }\n",
        ` export { a, b }\n${Array.from({ length: 3 }, () => "").join("")}`,
      )
      writeFileSync(join(dir, "pr.diff"), big)
      f.hub.create({ title: "Diff", owner: null })
      f.hub.putBlock("diff", "pr", `<Diff file="${join(dir, "pr.diff")}" title="PR" />`)
      const mdx = f.hub.getPage("diff").blocks[0]?.mdx ?? ""
      expect(mdx).toMatch(/file="[a-f0-9]{12}\.diff"/)
      const tree = f.hub.view("diff").blocks[0]?.tree
      expect(JSON.stringify(tree)).toContain('"name":"n","value":"1"')
    } finally {
      f.cleanup()
    }
  })

  test("a file that is not a diff is rejected", () => {
    const f = tempHub()
    try {
      writeFileSync(join(dir, "bad.patch"), "not a diff at all")
      f.hub.create({ title: "Diff", owner: null })
      expect(() =>
        f.hub.putBlock("diff", "pr", `<Diff file="${join(dir, "bad.patch")}" />`),
      ).toThrow(/diff/)
    } finally {
      f.cleanup()
    }
  })
})

describe("copied patch", () => {
  test("keeps file headers, renames and no-newline markers, and parses back", () => {
    const patch = `diff --git a/old.ts b/new.ts
similarity index 90%
rename from old.ts
rename to new.ts
--- a/old.ts
+++ b/new.ts
@@ -1,2 +1,2 @@
 keep
-one
\\ No newline at end of file
+two
\\ No newline at end of file`
    const out = patchText(diffModel(patch))
    expect(out).toBe(patch)
    expect(patchText(diffModel(out))).toBe(out)
  })
})
