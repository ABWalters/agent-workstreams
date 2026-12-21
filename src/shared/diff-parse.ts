// biome-ignore-all lint/suspicious/noAssignInExpressions: kept in the parser's own style
/** A diff that does not parse; `line` is 1-based within the diff text. */
export class SourceError extends Error {
  constructor(
    readonly line: number,
    message: string,
  ) {
    super(message)
  }
}

/** Pure parser for `git diff`, `gh pr diff` and `diff -u` output. No DOM, no lit. */

export type DiffStatus = "added" | "deleted" | "renamed" | "modified" | "binary"

export interface DiffRow {
  kind: "ctx" | "add" | "del" | "meta"
  /** The line without its `+`, `-` or space sign. */
  text: string
  /** Old-side line number (ctx, del). */
  old?: number
  /** New-side line number (ctx, add). */
  new?: number
}

export interface DiffHunk {
  /** The whole `@@ -a,b +c,d @@ context` line. */
  header: string
  /** The text after the closing `@@`. */
  context: string
  oldStart: number
  newStart: number
  rows: DiffRow[]
}

export interface DiffFile {
  /** The new path; the old one for a deletion. */
  path: string
  oldPath: string
  status: DiffStatus
  /** `similarity index` of a rename, in percent. */
  similarity?: number
  /** `100644 → 100755` when the mode changed. */
  mode?: string
  adds: number
  dels: number
  hunks: DiffHunk[]
}

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/

const unquote = (p: string): string => p.replace(/^"(.*)"$/, "$1").replace(/\t.*$/, "")
const strip = (p: string, side: "a" | "b"): string =>
  unquote(p).replace(new RegExp(`^${side}/`), "")

interface Draft extends DiffFile {
  header: boolean
  oldMode?: string
  newMode?: string
}

function gitPaths(rest: string): [string, string] {
  const same = rest.match(/^"?a\/(.+?)"? "?b\/\1"?$/)
  if (same) return [same[1], same[1]]
  const m = rest.match(/^"?a\/(.+?)"? "?b\/(.+?)"?$/)
  return m ? [m[1], m[2]] : [rest, rest]
}

/** Parses a unified diff of any number of files. Throws `SourceError` when no file is found or a hunk line has no header. */
export function parseDiff(text: string): DiffFile[] {
  const lines = text.split("\n").map((l) => l.replace(/\r$/, ""))
  const files: Draft[] = []
  let file: Draft | null = null
  let hunk: DiffHunk | null = null
  let oldN = 0
  let newN = 0
  let leftOld = 0
  let leftNew = 0

  const start = (path: string, oldPath = path): Draft => {
    const draft: Draft = {
      path,
      oldPath,
      status: "modified",
      adds: 0,
      dels: 0,
      hunks: [],
      header: true,
    }
    files.push(draft)
    hunk = null
    leftOld = leftNew = 0
    return draft
  }

  const row = (f: Draft, h: DiffHunk, line: string): void => {
    const sign = line[0]
    const body = line.slice(1)
    if (sign === "+") {
      h.rows.push({ kind: "add", text: body, new: newN++ })
      f.adds++
      leftNew--
    } else if (sign === "-") {
      h.rows.push({ kind: "del", text: body, old: oldN++ })
      f.dels++
      leftOld--
    } else {
      h.rows.push({ kind: "ctx", text: body, old: oldN++, new: newN++ })
      leftOld--
      leftNew--
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const n = i + 1

    // a hunk whose header counts are too large still ends at the next header
    if (
      file &&
      hunk &&
      (leftOld > 0 || leftNew > 0) &&
      (line.startsWith("@@ -") || line.startsWith("diff --git "))
    )
      leftOld = leftNew = 0

    if (file && hunk && (leftOld > 0 || leftNew > 0)) {
      if (line[0] === "\\") hunk.rows.push({ kind: "meta", text: line.slice(1).trim() })
      else row(file, hunk, line === "" ? " " : line)
      continue
    }

    if (line.startsWith("diff --git ")) {
      const [from, to] = gitPaths(line.slice(11))
      file = start(to, from)
    } else if (line.startsWith("--- ") && lines[i + 1]?.startsWith("+++ ")) {
      const f = file && file.header ? file : (file = start(""))
      const from = unquote(line.slice(4))
      const to = unquote(lines[i + 1].slice(4))
      if (from !== "/dev/null") f.oldPath = strip(from, "a")
      if (to !== "/dev/null") f.path = strip(to, "b")
      if (from === "/dev/null") {
        f.status = "added"
        f.oldPath = f.path
      } else if (to === "/dev/null") {
        f.status = "deleted"
        f.path = f.oldPath
      }
      i++
    } else if (line.startsWith("@@")) {
      const m = line.match(HUNK)
      if (!file)
        throw new SourceError(
          n,
          "hunk header before any file header (expected `diff --git` or `---` / `+++`)",
        )
      if (!m) throw new SourceError(n, "bad hunk header, expected `@@ -a,b +c,d @@`")
      file.header = false
      hunk = { header: line, context: m[5], oldStart: +m[1], newStart: +m[3], rows: [] }
      file.hunks.push(hunk)
      oldN = +m[1]
      newN = +m[3]
      leftOld = m[2] === undefined ? 1 : +m[2]
      leftNew = m[4] === undefined ? 1 : +m[4]
    } else if (file && file.header) {
      const f = file
      let m: RegExpMatchArray | null
      if (line.startsWith("new file mode")) f.status = "added"
      else if (line.startsWith("deleted file mode")) f.status = "deleted"
      else if ((m = line.match(/^rename from (.+)$/))) {
        f.status = "renamed"
        f.oldPath = unquote(m[1])
      } else if ((m = line.match(/^rename to (.+)$/))) {
        f.status = "renamed"
        f.path = unquote(m[1])
      } else if ((m = line.match(/^similarity index (\d+)%/))) f.similarity = +m[1]
      else if ((m = line.match(/^old mode (\d+)/))) f.oldMode = m[1]
      else if ((m = line.match(/^new mode (\d+)/))) f.newMode = m[1]
      else if (/^Binary files .* differ$/.test(line) || line.startsWith("GIT binary patch"))
        f.status = "binary"
      else if (line && " +-".includes(line[0]))
        throw new SourceError(n, "diff line before any hunk header (`@@ -a,b +c,d @@`)")
    } else if (file && hunk && line[0] === "\\") {
      hunk.rows.push({ kind: "meta", text: line.slice(1).trim() })
    } else if (line && " +-".includes(line[0]) && !line.startsWith("diff ")) {
      // lenient: a hunk whose header counts are too small keeps its extra lines
      if (!file || !hunk) throw new SourceError(n, "diff line before any file or hunk header")
      row(file, hunk, line)
    }
  }

  if (!files.length)
    throw new SourceError(
      1,
      "no file found: expected `diff --git a/x b/x` or `--- a/x` / `+++ b/x`",
    )

  return files.map((f) => ({
    path: f.path,
    oldPath: f.oldPath,
    status: f.status,
    similarity: f.similarity,
    mode:
      f.oldMode && f.newMode && f.oldMode !== f.newMode ? `${f.oldMode} → ${f.newMode}` : undefined,
    adds: f.adds,
    dels: f.dels,
    hunks: f.hunks,
  }))
}
