// The rules of one block write, the same in both hubs: what is checked, what settled Decisions
// leave behind, and how a block's record changes. The hub stores the result.
import { type BlockRef, isBlockId } from "@threadwrangler/contract"
import { type Described, describeBlock } from "./mdx.ts"
import { type CutDecision, cutDecisions } from "./settled.ts"

export const MAX_BLOCK_BYTES = 64 * 1024

// A write refused before the MDX is read. A problem in the MDX itself is a BlockError.
export class WriteRefused extends Error {}

export type CheckedBlock = {
  // The MDX the page keeps: empty removes the block.
  source: string
  // Null when nothing is left to keep.
  described: Described | null
  // Decisions cut out: the done ones, and the ones the page has already shown.
  settled: CutDecision[]
}

export function checkBlock(
  block: string,
  mdx: string,
  // `gone`: keys of Decisions that may not come back (settled.ts).
  opts: { internal?: boolean; gone?: (key: string) => boolean } = {},
): CheckedBlock {
  if (!isBlockId(block)) {
    throw new WriteRefused(`block id "${block}" must be lowercase letters, digits or dashes`)
  }
  if (mdx.length > MAX_BLOCK_BYTES) {
    throw new WriteRefused(`block "${block}" is over ${MAX_BLOCK_BYTES} bytes`)
  }
  // The whole block is checked against the write limits first, so a settled Decision is too.
  describeBlock(block, mdx, { ...opts, limits: true })
  // Settled Decisions are cut out first; the live part is what the page keeps.
  const { live, cut: settled } = cutDecisions(block, mdx, (d) => d.done || !!opts.gone?.(d.key))
  if (live.trim() === "") return { source: "", described: null, settled }
  return { source: live, described: describeBlock(block, live, opts), settled }
}

// The record of a block after `block` is written over `existing` (the record and MDX there now).
export function nextRef(
  block: { id: string; kind: string; source: string },
  existing: { ref: BlockRef; source: string } | undefined,
  at: Date,
  revision = 0,
  // The record a reset took off, when it puts the same text back: its version stays.
  kept?: BlockRef,
): { ref: BlockRef; edited: boolean } {
  const stamp = at.toISOString()
  const old = existing?.ref
  const edited = old !== undefined && existing?.source !== block.source
  const changed = edited ? stamp : old?.changed
  // The version is the time of the last change, and never lower than the one before.
  const version = old
    ? edited
      ? Math.max(at.getTime(), old.version + 1)
      : old.version
    : at.getTime()
  // Work keeps its start while it is reworded, and its result remembers there was one.
  const prior = old ?? kept
  const started =
    block.kind === "WorkInProgress"
      ? prior?.kind === "WorkInProgress"
        ? prior.started
        : stamp
      : prior?.started
  const ref: BlockRef = {
    ...(started ? { started } : {}),
    id: block.id,
    kind: block.kind,
    since: old ? old.since : stamp,
    ...(changed ? { changed } : {}),
    createdAt: old?.createdAt ?? kept?.createdAt ?? stamp,
    updatedAt: old && !edited ? old.updatedAt : (kept?.updatedAt ?? stamp),
    version: kept?.version ?? version,
    revision: old && !edited ? (old.revision ?? 0) : revision,
  }
  return { ref, edited }
}
