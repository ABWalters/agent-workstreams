// Which live blocks the agent has not touched for a while. A page counts a revision for each write
// that changes its blocks; each block remembers the revision of its last change.
import { guide } from "@threadwrangler/guidance"
import { visibleProse } from "@threadwrangler/pages/limits"

export const OUTDATED_REVISIONS = 4
const LISTED = 5
const LINE_CHARS = 50

// The first line a reader sees, without Markdown markers.
function firstLine(source: string): string {
  const line = visibleProse(source)
    .split("\n")
    .map((l) => l.replace(/^[\s#>*+-]+(\[![A-Z]+\])?/, "").trim())
    .find((l) => l !== "")
  const chars = [...(line ?? "")]
  return chars.length > LINE_CHARS ? `${chars.slice(0, LINE_CHARS).join("")}…` : chars.join("")
}

// The hint for a write's result, or "" when no block is old enough.
export function outdatedHint(blocks: { id: string; age: number; source: string }[]): string {
  const hint = guide("hints/outdated")
  const old = blocks.filter((b) => b.age >= OUTDATED_REVISIONS)
  if (old.length === 0) return ""
  const named = old.slice(0, LISTED).map((b) => {
    const line = firstLine(b.source)
    return line
      ? hint.section("Block", { id: b.id, line })
      : hint.section("Block without a line", { id: b.id })
  })
  const more = old.length > LISTED ? ` ${hint.section("More", { count: old.length - LISTED })}` : ""
  return hint.section("Text", {
    "limit.revisions": OUTDATED_REVISIONS,
    blocks: named.join(", "),
    more,
  })
}
