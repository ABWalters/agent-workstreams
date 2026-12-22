// Wire types of "what changed since you last read": the hub keeps what the user last read of each
// block and says what differs now (hub/reads.ts); the viewer marks it.
import type { BlockView } from "./types.ts"

export type ChangeKind = "new" | "updated" | "removed"

export type ChangeEntry = {
  id: string
  kind: ChangeKind
  // The version a read acknowledges; for a removed block, the version that was last read.
  version: number
  // True for the lasting mark of a change already read, in the current round.
  read: boolean
  // The block as last read, for the changes and for a removed block's old text.
  before?: BlockView
  // When `before` was read.
  since?: string
  // A removed block only: the block on the page it followed, null at the top.
  after?: string | null
}

// `opened` is false for a page never opened: it gets one "New page" badge and no block marks.
export type PageChanges = { opened: boolean; entries: ChangeEntry[] }

// Home's counts of unread changes. A removed block counts as updated.
export type ReadCounts = { opened: boolean; fresh: number; updated: number }

export type ReadRequest =
  | { action: "open" }
  | { action: "all" }
  | { action: "read"; items: { id: string; version: number }[] }
  | { action: "unread"; ids: string[] }
