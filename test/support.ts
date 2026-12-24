import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type BatchItem, fingerprintOf } from "@threadwrangler/contract"
import { Hub } from "../src/hub/hub.ts"
import type { RootOf } from "../src/hub/owner.ts"
import type { WakeResult } from "../src/hub/wake.ts"
import { Store } from "../src/store/store.ts"

export type Woken = { session: string; text: string }

// A hub over a temp root whose waker records every turn it would start, instead of calling OpenCode.
export function tempHub(
  wakeResult: WakeResult = { delivered: true },
  holdMs = 60_000,
  roots: RootOf = async (session) => session,
) {
  const root = mkdtempSync(join(tmpdir(), "threadwrangler-test-"))
  const woken: Woken[] = []
  const wake = async (session: string, text: string) => {
    woken.push({ session, text })
    return wakeResult
  }
  const hub = new Hub(new Store(root), wake, { holdMs, roots })
  return { hub, root, woken, wake, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

// Submits a batch as a client that has just shown the current page would: each answer or tick that
// names no version gets the version the block has now. Tests of a stale version call hub.submitBatch
// directly instead.
export function submitSeen(hub: Hub, ws: string, items: BatchItem[] | string) {
  if (!Array.isArray(items)) return hub.submitBatch(ws, items)
  const blocks = hub.view(ws).blocks
  return hub.submitBatch(
    ws,
    items.map((item) => {
      if ((item.kind !== "answer" && item.kind !== "done") || item.fingerprint) return item
      const block = blocks.find((b) => b.id === item.block)
      const question = item.kind === "answer" ? item.question : undefined
      const fingerprint = block ? fingerprintOf(block, question) : undefined
      return { ...item, fingerprint }
    }),
  )
}
