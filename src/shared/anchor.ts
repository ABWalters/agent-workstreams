// Where a comment sits inside a block: a line of a code fence or a diff. The key names the fence by
// its position in the block (code 1, code 2, ...), so it stays stable when other text is edited.
//   code:<n>:<line>               line of the n-th fence (a range a-b is allowed)
//   diff:<n>:<path>:<line>        a new line, or -<old line> for a removed one
//   diff:<n>:<path>:@<k>          the k-th hunk of the file
//   diff:<n>:<path>               the whole file
const CODE = /^code:\d{1,3}:\d{1,6}(?:-\d{1,6})?$/
const DIFF = /^diff:\d{1,3}:[^\s:][^\n]{0,400}$/
const TAIL = /:(-?\d{1,7}|@\d{1,4})$/

export const codeAnchor = (n: number, line: number | string) => `code:${n}:${line}`
export const diffAnchor = (n: number, path: string, at?: number | string) =>
  at === undefined ? `diff:${n}:${path}` : `diff:${n}:${path}:${at}`

export function validAnchor(anchor: string): boolean {
  return anchor.length <= 500 && (CODE.test(anchor) || DIFF.test(anchor))
}

// A short phrase for the agent and the user: `code 1 line 34`, `diff 1 src/a.ts new line 34`.
export function anchorLabel(anchor: string): string {
  const [kind, n] = anchor.split(":")
  if (kind === "code") return `code ${n} line ${anchor.split(":")[2]}`
  const rest = anchor.slice(`diff:${n}:`.length)
  const tail = TAIL.exec(rest)
  const path = tail ? rest.slice(0, tail.index) : rest
  const at = tail?.[1]
  if (!at) return `diff ${n} ${path}`
  if (at.startsWith("@")) return `diff ${n} ${path} hunk ${at.slice(1)}`
  return at.startsWith("-")
    ? `diff ${n} ${path} old line ${at.slice(1)}`
    : `diff ${n} ${path} new line ${at}`
}
