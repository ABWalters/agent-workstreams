// The shapes the hub stores in a block's tree for a code fence and a diff, and the builders that
// make them. Tokens are plain strings or [kind, text] pairs; the viewer puts them in the page as
// text nodes, so nothing here is ever markup.
import { type DiffFile, parseDiff, SourceError } from "./diff-parse.ts"
import { highlight } from "./highlight.ts"

export { SourceError }
export type Tok = string | [string, string]
export type DiffRowView = { k: "c" | "a" | "d" | "m"; x: Tok[]; o?: number; n?: number }
export type DiffHunkView = { header: string; context: string; rows: DiffRowView[] }
export type DiffFileView = {
  path: string
  oldPath: string
  status: DiffFile["status"]
  similarity?: number
  mode?: string
  adds: number
  dels: number
  hunks: DiffHunkView[]
}

const ALIASES: Record<string, string> = {
  javascript: "js",
  jsx: "js",
  mjs: "js",
  cjs: "js",
  typescript: "ts",
  mts: "ts",
  shell: "sh",
  bash: "sh",
  zsh: "sh",
  console: "sh",
  python: "py",
  htm: "html",
  svg: "xml",
}

export const langName = (lang: string | null | undefined): string => {
  const l = (lang ?? "").toLowerCase()
  return ALIASES[l] ?? l
}

export const langOfPath = (path: string): string => langName(/\.([A-Za-z0-9]+)$/.exec(path)?.[1])

// One token list per line. Plain text is a bare string.
export function tokenLines(lang: string, code: string): Tok[][] {
  return highlight(lang, code).map((line) => line.map((t) => (t.kind ? [t.kind, t.text] : t.text)))
}

const HEADER = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/

// Parses a unified diff and checks each hunk's line counts against its header. Throws SourceError
// with a 1-based line within the diff.
export function diffModel(text: string): DiffFileView[] {
  const files = parseDiff(text)
  if (!files.some((f) => f.hunks.length > 0) && files.every((f) => f.status === "modified")) {
    throw new SourceError(1, "the diff has no hunks (@@ -a,b +c,d @@)")
  }
  const lines = text.split("\n")
  return files.map((f) => {
    const lang = langOfPath(f.path)
    return {
      path: f.path,
      oldPath: f.oldPath,
      status: f.status,
      ...(f.similarity === undefined ? {} : { similarity: f.similarity }),
      ...(f.mode ? { mode: f.mode } : {}),
      adds: f.adds,
      dels: f.dels,
      hunks: f.hunks.map((h) => {
        const m = HEADER.exec(h.header)
        const old = h.rows.filter((r) => r.kind === "ctx" || r.kind === "del").length
        const next = h.rows.filter((r) => r.kind === "ctx" || r.kind === "add").length
        const want = [m?.[1] === undefined ? 1 : +m[1], m?.[2] === undefined ? 1 : +m[2]]
        if (old !== want[0] || next !== want[1]) {
          const at = lines.indexOf(h.header) + 1
          throw new SourceError(
            at || 1,
            `hunk has ${old} old and ${next} new lines, but its header says ${want[0]} and ${want[1]}`,
          )
        }
        return {
          header: h.header,
          context: h.context,
          rows: h.rows.map((r) => {
            const k = r.kind === "add" ? "a" : r.kind === "del" ? "d" : r.kind === "ctx" ? "c" : "m"
            const x = k === "m" ? [r.text] : (tokenLines(lang, r.text)[0] ?? [])
            return {
              k,
              x,
              ...(r.old === undefined ? {} : { o: r.old }),
              ...(r.new === undefined ? {} : { n: r.new }),
            }
          }),
        }
      }),
    }
  })
}

export const tokText = (t: Tok): string => (typeof t === "string" ? t : t[1])

/** The diff as a patch `git apply` and `diffModel` both read: full file headers, paths and
 * no-newline markers kept. */
export function patchText(files: DiffFileView[]): string {
  const lines: string[] = []
  for (const f of files) {
    const from = f.status === "added" ? "/dev/null" : `a/${f.oldPath}`
    const to = f.status === "deleted" ? "/dev/null" : `b/${f.path}`
    lines.push(`diff --git a/${f.oldPath} b/${f.path}`)
    if (f.status === "renamed") {
      lines.push(`similarity index ${f.similarity ?? 100}%`, `rename from ${f.oldPath}`)
      lines.push(`rename to ${f.path}`)
    }
    if (f.status === "binary") {
      lines.push(`Binary files ${from} and ${to} differ`)
      continue
    }
    if (f.hunks.length === 0) continue
    lines.push(`--- ${from}`, `+++ ${to}`)
    for (const h of f.hunks) {
      lines.push(h.header)
      for (const r of h.rows) {
        const body = r.x.map(tokText).join("")
        lines.push(
          r.k === "m" ? `\\ ${body}` : `${r.k === "a" ? "+" : r.k === "d" ? "-" : " "}${body}`,
        )
      }
    }
  }
  return lines.join("\n")
}
