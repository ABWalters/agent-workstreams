// A Decision stays on the page until the agent's next page write. This plans one write: what each
// block on the page would lose, and which Decisions may not come back.
import { createHash } from "node:crypto"
import { type Cut, cutDecisions } from "@threadwrangler/pages/settled"

// Enough to know a re-sent Decision long after it left, without the page record growing for ever.
const REMEMBERED = 200

export type Leaving = {
  // Every block on the page, with its Decisions cut out.
  blocks: Map<string, Cut>
  onPage: (key: string) => boolean
  shown: (key: string) => boolean
  // Keys already archived by this write.
  archived: Set<string>
  // The page's new memory, once the write has happened.
  remember: () => string[]
}

const hashOf = (key: string) => createHash("sha256").update(key).digest("hex").slice(0, 16)

export function leavingDecisions(
  blocks: { id: string; source: string }[],
  memory: string[] = [],
): Leaving {
  const cuts = new Map(blocks.map((b) => [b.id, cutDecisions(b.id, b.source, () => true)]))
  const live = new Set([...cuts.values()].flatMap((c) => c.cut.map((d) => hashOf(d.key))))
  const before = new Set(memory)
  const archived = new Set<string>()
  return {
    blocks: cuts,
    onPage: (key) => live.has(hashOf(key)),
    shown: (key) => live.has(hashOf(key)) || before.has(hashOf(key)),
    archived,
    remember: () =>
      [...new Set([...memory, ...live, ...[...archived].map(hashOf)])].slice(-REMEMBERED),
  }
}
