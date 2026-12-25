// Where a comment sits inside a block: a line of a code fence or a diff. The key names the fence by
// its position in the block (code 1, code 2, ...), so it stays stable when other text is edited.
//   code:<n>:<line>               line of the n-th fence (a range a-b is allowed)
//   diff:<n>:<path>:<line>        a new line, or -<old line> for a removed one
//   diff:<n>:<path>:@<k>          the k-th hunk of the file
//   diff:<n>:<path>               the whole file
// Or which piece of the block it is on (see ui/parts.ts), with the heading above it:
//   part:<kind>:<n>[:<heading>]   the n-th piece of that kind, e.g. part:paragraph:2:Rollout
const CODE = /^code:\d{1,3}:\d{1,6}(?:-\d{1,6})?$/
const DIFF = /^diff:\d{1,3}:[^\s:][^\n]{0,400}$/
const PART_WORDS = {
  heading: "heading",
  paragraph: "paragraph",
  item: "list item",
  table: "table",
  code: "code block",
  diff: "diff",
  quote: "quote",
  callout: "callout",
  section: "collapsible section",
  diagram: "diagram",
  picture: "picture",
  card: "card",
  rule: "rule",
  scenario: "scenario",
  step: "step",
  event: "event",
  outcome: "outcome",
} as const
export type PartKind = keyof typeof PART_WORDS
const PART = new RegExp(
  `^part:(${Object.keys(PART_WORDS).join("|")}):(\\d{1,4})(?::([^\\n]{1,120}))?$`,
)
const HEADING_MAX = 80

export const partWord = (kind: PartKind) => PART_WORDS[kind]

export function partAnchor(kind: PartKind, n: number, heading = "") {
  const under = heading.length > HEADING_MAX ? `${heading.slice(0, HEADING_MAX - 1)}…` : heading
  return `part:${kind}:${n}${under ? `:${under}` : ""}`
}

// The piece a part anchor names, without its heading; null for any other anchor.
export function partKey(anchor: string | undefined): string | null {
  const match = anchor ? PART.exec(anchor) : null
  return match ? `${match[1]}:${match[2]}` : null
}

const TAIL = /:(-?\d{1,7}|@\d{1,4})$/

export const codeAnchor = (n: number, line: number | string) => `code:${n}:${line}`
export const diffAnchor = (n: number, path: string, at?: number | string) =>
  at === undefined ? `diff:${n}:${path}` : `diff:${n}:${path}:${at}`

export function validAnchor(anchor: string): boolean {
  return anchor.length <= 500 && (CODE.test(anchor) || DIFF.test(anchor) || PART.test(anchor))
}

// A short phrase for the agent and the user: `code 1 line 34`, `diff 1 src/a.ts new line 34`,
// `paragraph 2 under "Rollout"`.
export function anchorLabel(anchor: string): string {
  const part = PART.exec(anchor)
  if (part) {
    const [, kind, at, heading] = part
    const under = heading ? ` under "${heading}"` : ""
    return `${PART_WORDS[kind as PartKind]} ${at}${under}`
  }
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
