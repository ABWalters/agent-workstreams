// How a diff is shown: the word marks of paired lines, and which files start open.
import { type DiffFileView, type DiffRowView, diffAnchor } from "@threadwrangler/contract"
import { lineText } from "./terminal.ts"
import { type DiffRun, wordDiff } from "./word-diff.ts"

const FOLD_ROWS = 400
const LOCKS =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock)$/

// Word marks for the i-th removed line against the i-th added line of one change run.
export function diffMarks(rows: DiffRowView[]): Map<DiffRowView, DiffRun[]> {
  const out = new Map<DiffRowView, DiffRun[]>()
  for (let i = 0; i < rows.length; ) {
    const dels: DiffRowView[] = []
    const adds: DiffRowView[] = []
    while (rows[i]?.k === "d") dels.push(rows[i++] as DiffRowView)
    while (rows[i]?.k === "a") adds.push(rows[i++] as DiffRowView)
    if (dels.length === 0 && adds.length === 0) i++
    for (let j = 0; j < Math.min(dels.length, adds.length); j++) {
      const d = dels[j] as DiffRowView
      const a = adds[j] as DiffRowView
      const parts = wordDiff(lineText(d.x), lineText(a.x))
      const same = parts.filter((p) => p.kind === "same").reduce((n, p) => n + p.text.length, 0)
      const total = parts.reduce((n, p) => n + p.text.length, 0)
      if (total > 0 && same / total >= 0.4) {
        out.set(
          d,
          parts.filter((p) => p.kind !== "add"),
        )
        out.set(
          a,
          parts.filter((p) => p.kind !== "del"),
        )
      }
    }
  }
  return out
}

// A file with a comment on it opens; a huge one, a lockfile or a folded path starts shut.
export function diffStartsOpen(
  file: DiffFileView,
  fold: string[],
  n: number,
  commented: Iterable<string> = [],
): boolean {
  const key = diffAnchor(n, file.path)
  if ([...commented].some((a) => a === key || a.startsWith(`${key}:`))) return true
  const rows = file.hunks.reduce((sum, h) => sum + h.rows.length, 0)
  if (rows > FOLD_ROWS || LOCKS.test(file.path)) return false
  return !fold.some((p) => file.path.startsWith(p))
}
