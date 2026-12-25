// A word diff between two texts: the longest common subsequence of their words and spaces, then the
// runs of same, added and removed text. Small inputs only; a very large pair is shown as a whole
// replacement rather than an O(n*m) table.
export type DiffRun = { kind: "same" | "add" | "del"; text: string }

const MAX_CELLS = 4_000_000

export function wordDiff(before: string, after: string): DiffRun[] {
  const a = before.split(/(\s+)/).filter((t) => t !== "")
  const b = after.split(/(\s+)/).filter((t) => t !== "")
  if (a.length * b.length > MAX_CELLS) {
    return merge([
      { kind: "del", text: before },
      { kind: "add", text: after },
    ])
  }
  // lcs[i][j]: the common length of a[i..] and b[j..].
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  )
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i]![j] =
        a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!)
    }
  }
  const parts: DiffRun[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      parts.push({ kind: "same", text: a[i]! })
      i++
      j++
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      parts.push({ kind: "del", text: a[i]! })
      i++
    } else {
      parts.push({ kind: "add", text: b[j]! })
      j++
    }
  }
  while (i < a.length) parts.push({ kind: "del", text: a[i++]! })
  while (j < b.length) parts.push({ kind: "add", text: b[j++]! })
  return merge(parts)
}

// Joins neighbouring parts of one kind, so the view draws one span per run.
function merge(parts: DiffRun[]): DiffRun[] {
  const out: DiffRun[] = []
  for (const part of parts) {
    const last = out.at(-1)
    if (last && last.kind === part.kind) last.text += part.text
    else out.push({ ...part })
  }
  return out
}
