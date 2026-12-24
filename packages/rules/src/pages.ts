// A workstream's page over a storage port: agents write blocks, the owner reads the view. The
// block rules are @status-hub/pages; this decides what a whole write does to a page.
import type {
  Batch,
  HomeResponse,
  Interactive,
  SentSend,
  Turn,
  Workstream,
  WorkstreamView,
} from "@status-hub/contract"
import { pageProblem, pageSize } from "@status-hub/pages/limits"
import { BlockError } from "@status-hub/pages/mdx"
import { turnOf } from "@status-hub/pages/turn"
import { blockView, pendingOf } from "@status-hub/pages/view"
import { checkBlock, nextRef, WriteRefused } from "@status-hub/pages/write"
import { HubError, notFound } from "./errors.ts"
import type { AnswerStore, PageStore, StoredBlock } from "./ports.ts"

const questionOf = (i: Interactive): string =>
  i.type === "ask"
    ? i.question
    : i.type === "action"
      ? i.label
      : i.type === "asks"
        ? (i.asks[0]?.question ?? i.title)
        : i.to

// What the viewer's Sent card shows. Here a send is acknowledged once the agent has read it. There
// is no Undo yet, so a held send is shown as sent.
function sendsOf(batches: Batch[]): SentSend[] {
  const live = batches.filter((b) => b.state !== "undone").sort((a, b) => a.seq - b.seq)
  const newestRead = live.filter((b) => b.pickedAt).at(-1)
  return live
    .filter((b) => !b.pickedAt || b.id === newestRead?.id)
    .map((b) => ({
      id: b.id,
      at: b.at,
      state: b.state === "held" ? "sent" : b.state,
      holdUntil: null,
      sentAt: b.sentAt ?? null,
      ackedAt: b.pickedAt ?? null,
      noListener: b.state === "undelivered",
      items: b.responses,
    }))
}

export type PagesService = ReturnType<typeof createPagesService>

export function createPagesService(
  store: PageStore & Pick<AnswerStore, "workstreams">,
  now: () => Date = () => new Date(),
) {
  const get = (id: string): Workstream => {
    const found = store.workstream(id)
    if (!found) throw notFound(`workstream "${id}"`)
    return found
  }

  // One block of a write, checked. Source "" takes the block off the page.
  const prepare = ({ id, mdx }: { id: string; mdx: string }) => {
    try {
      const { source, described, settled } = checkBlock(id, mdx)
      // A finished Decision leaves the page for Earlier version, which is not kept here yet.
      // Refused, so that nothing the agent wrote is thrown away.
      if (settled.length > 0) {
        throw new HubError(
          `block "${id}": a settled Decision (actedOn or supersededBy) cannot be kept here yet; leave it out`,
        )
      }
      // These need somewhere to keep files, which the hosted hub does not have yet.
      if (described && (described.images.length > 0 || described.assets.length > 0)) {
        throw new HubError(`block "${id}": pictures are not supported here yet`)
      }
      return { id, source, kind: described?.kind ?? "" }
    } catch (error) {
      if (error instanceof BlockError || error instanceof WriteRefused) {
        throw new HubError(error.message)
      }
      throw error
    }
  }

  const sizeOf = (blocks: StoredBlock[]) => pageSize(blocks.map((b) => b.source))

  return {
    getPage(id: string) {
      const blocks = store.blocks(id)
      return {
        workstream: get(id),
        blocks: blocks.map(({ ref, source }) => ({ id: ref.id, kind: ref.kind, mdx: source })),
      }
    },

    // All or nothing: every block is checked before the page changes.
    putBlocks(id: string, items: { id: string; mdx: string }[], reset = false) {
      const workstream = get(id)
      if (new Set(items.map((i) => i.id)).size !== items.length) {
        throw new HubError("a block is listed twice")
      }
      const prepared = items.map(prepare)
      const current = store.blocks(id)
      const next = reset ? [] : [...current]
      const at = now()
      for (const block of prepared) {
        const index = next.findIndex((b) => b.ref.id === block.id)
        if (block.source.trim() === "") {
          if (index >= 0) next.splice(index, 1)
          continue
        }
        const before = current.find((b) => b.ref.id === block.id)
        const { ref } = nextRef(block, before, at)
        const stored = { ref, source: block.source }
        if (index >= 0) next[index] = stored
        else next.push(stored)
      }
      const problem = pageProblem(sizeOf(current), sizeOf(next))
      if (problem) throw new HubError(problem)
      store.setBlocks(id, next)
      store.updateWorkstream({ ...workstream, updatedAt: at.toISOString() })
      return prepared.map(({ id: block, kind }) => ({ id: block, kind }))
    },

    // Home's payload. What this hub does not keep yet is empty.
    home(): HomeResponse {
      const home = store.workstreams().map((workstream) => {
        const { turn, blocks } = this.view(workstream.id)
        const open = blocks.filter((b) => pendingOf(b.id, b.interactive, new Set()) > 0)
        const first = open[0]?.interactive
        return {
          workstream,
          turn,
          needsYou: open.reduce((n, b) => n + pendingOf(b.id, b.interactive, new Set()), 0),
          latestNote: null,
          question: first ? questionOf(first) : null,
          changes: { opened: false, fresh: 0, updated: 0 },
          sent: null,
          stale: null,
          nudge: null,
        }
      })
      return { home, away: [], sessions: [], requests: [] }
    },

    view(id: string): WorkstreamView {
      const workstream = get(id)
      const batches = store.batches(id)
      const blocks = store.blocks(id).map(({ ref, source }) => blockView(ref, source, [], []))
      const pending = blocks.filter((b) => pendingOf(b.id, b.interactive, new Set()) > 0)
      const turn: Turn = turnOf(
        store.blocks(id).flatMap(({ ref }) => (pending.some((p) => p.id === ref.id) ? [ref] : [])),
        [],
        batches,
      )
      // What the hosted hub does not keep yet is empty, so the viewer can read this as it is.
      return {
        workstream,
        turn,
        blocks,
        events: [],
        notes: [],
        changes: { opened: false, entries: [] },
        archives: [],
        undelivered: batches.filter((b) => b.state === "undelivered").map((b) => b.id),
        sends: sendsOf(batches),
        holder: null,
        stale: null,
        stopped: null,
        nudges: [],
      }
    },
  }
}
