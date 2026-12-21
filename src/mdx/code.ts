// Fenced code and diff blocks. A fence becomes a tree node holding its highlighted tokens, so the
// viewer shows it without a highlighter and never turns code into markup. `fail` raises the
// block's error at a source line.
import { diffModel, langName, SourceError, tokenLines } from "../shared/code-model.ts"

export type Fail = (line: number | null, message: string) => never
type Fence = {
  type: string
  lang?: string | null
  meta?: string | null
  value?: string
  position?: { start: { line: number } }
  [key: string]: unknown
}

const META = /([A-Za-z]\w*)=(?:"([^"]*)"|(\S+))/g
const KEYS: Record<string, string[]> = { code: ["title", "start", "hl"], diff: ["title", "fold"] }
const MAX_TITLE = 200

function meta(node: Fence, kind: "code" | "diff", fail: Fail): Record<string, string> {
  const line = node.position?.start.line ?? null
  const text = node.meta ?? ""
  const out: Record<string, string> = {}
  for (const m of text.matchAll(META)) {
    const key = m[1] ?? ""
    if (!KEYS[kind]?.includes(key)) {
      fail(line, `a ${kind} fence has no option "${key}" (use ${KEYS[kind]?.join(", ")})`)
    }
    out[key] = m[2] ?? m[3] ?? ""
  }
  const rest = text.replace(META, "").trim()
  if (rest) fail(line, `unexpected "${rest}" after the fence language; write options as key=value`)
  if ((out.title?.length ?? 0) > MAX_TITLE) fail(line, "fence title is too long")
  return out
}

function lineList(value: string, total: number, line: number | null, fail: Fail): number[] {
  const out = new Set<number>()
  for (const part of value.split(",")) {
    const m = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(part.trim())
    if (!m) fail(line, `hl= is a list of line numbers or ranges, like hl=3,5-7 (got "${value}")`)
    const from = Number(m[1])
    const to = Number(m[2] ?? m[1])
    if (to < from) fail(line, `hl range ${part} runs backwards`)
    for (let i = from; i <= Math.min(to, from + total); i++) out.add(i)
  }
  return [...out]
}

// Turns a `code` node into a "codeBlock" or "diffBlock" node. `n` is its place among the block's
// fences (1, 2, ...), which comment anchors use.
export function fenceNode(node: Fence, n: number, fail: Fail): void {
  const line = node.position?.start.line ?? null
  const value = node.value ?? ""
  if (node.lang === "diff") {
    const opts = meta(node, "diff", fail)
    let files: ReturnType<typeof diffModel>
    try {
      files = diffModel(value)
    } catch (error) {
      if (error instanceof SourceError) fail((line ?? 0) + error.line, error.message)
      throw error
    }
    for (const key of Object.keys(node)) {
      if (key !== "position") delete node[key]
    }
    Object.assign(node, {
      type: "diffBlock",
      n,
      ...(opts.title ? { title: opts.title } : {}),
      fold: (opts.fold ?? "").split(/\s+/).filter(Boolean),
      files,
    })
    return
  }
  const opts = meta(node, "code", fail)
  const startText = opts.start ?? "1"
  if (!/^\d{1,6}$/.test(startText) || Number(startText) < 1) {
    fail(line, `start= must be a whole number from 1 (got "${startText}")`)
  }
  const lang = langName(node.lang)
  const lines = tokenLines(lang, value)
  const hl = opts.hl ? lineList(opts.hl, lines.length, line, fail) : []
  for (const key of Object.keys(node)) {
    if (key !== "position") delete node[key]
  }
  Object.assign(node, {
    type: "codeBlock",
    n,
    lang,
    ...(opts.title ? { title: opts.title } : {}),
    start: Number(startText),
    hl,
    lines,
  })
}
