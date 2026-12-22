// Send, Undo and Retry for one workstream, over a saved outbox. A send is written down with its id
// and its exact items before it is posted, so a lost answer or a restart posts the same batch
// again. The drafts leave only as they were sent, and come back when the hub refuses them.
import { type BatchItem, newBatchId } from "@status-hub/contract"
import { batchItems, EMPTY_DRAFTS, type Part } from "./draft-batch.ts"
import type { StoragePort } from "./ports.ts"
import { createStore } from "./store.ts"
import { ApiError, BatchRejected, type ItemError, type TransportPort } from "./transport.ts"

// What one owner of drafts gives a send; `null` when it did not answer.
export type Taken = { drafts: Part } | { refused: string } | null
export type DraftSide = {
  take(): Promise<Taken>
  // Both say whether they were done; an unreachable side is asked again.
  clear(sent: Part): Promise<boolean>
  restore(sent: Part): Promise<boolean>
}

type Entry = {
  id: string
  items: BatchItem[]
  page: Part
  reply: Part
  state: "unsent" | "sent" | "restoring"
  holdUntil?: string
  // The page no longer holds what was sent.
  cleared?: boolean
  // The reply's half is back already.
  replied?: boolean
}

export type SenderState = {
  sending: boolean
  // A send the hub has not answered: Retry posts it again.
  unsent: boolean
  error: string | null
  rejected: { items: BatchItem[]; errors: ItemError[] } | null
}

// An entry is kept this long after its hold, for an Undo tapped at the last moment.
const KEEP_MS = 60_000

export const outboxKey = (workstream: string) => `status-hub:outbox:${workstream}`

export function createSender(options: {
  workstream: string
  storage: StoragePort
  transport: Pick<TransportPort, "postBatch" | "undoBatch" | "retryBatch">
  page: DraftSide
  reply: DraftSide
  now?: () => number
  onSent?: () => void
}) {
  const { workstream, storage, transport, page, reply } = options
  const now = options.now ?? Date.now
  const key = outboxKey(workstream)
  let entries = load()
  const unsent = () => entries.some((e) => e.state === "unsent")
  const store = createStore<SenderState>({
    sending: false,
    unsent: unsent(),
    error: null,
    rejected: null,
  })
  const set = (patch: Partial<SenderState>) =>
    store.set({ ...store.getSnapshot(), ...patch, unsent: unsent() })

  function load(): Entry[] {
    try {
      return JSON.parse(storage.get(key) || "[]") as Entry[]
    } catch {
      return []
    }
  }
  function save() {
    try {
      storage.set(key, entries.length ? JSON.stringify(entries) : "")
    } catch {
      // No storage: the outbox lives as long as the client.
    }
    set({})
  }
  const drop = (entry: Entry) => {
    entries = entries.filter((e) => e !== entry)
    save()
  }

  // One thing at a time: a send, an undo and a settle never interleave.
  let queue: Promise<unknown> = Promise.resolve()
  const run = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job)
    queue = next.catch(() => {})
    return next
  }

  async function giveBack(entry: Entry) {
    entry.state = "restoring"
    save()
    // Once only: what is done with the text afterwards is the user's.
    if (!entry.replied) {
      entry.replied = await reply.restore(entry.reply)
      save()
    }
    if ((await page.restore(entry.page)) && entry.replied) drop(entry)
  }

  async function clearPage(entry: Entry) {
    if (entry.cleared || !(await page.clear(entry.page))) return
    entry.cleared = true
    save()
  }

  async function post(entry: Entry) {
    try {
      const batch = await transport.postBatch(workstream, entry.items, entry.id)
      entry.id = batch.batch
      entry.state = "sent"
      entry.holdUntil = batch.holdUntil
      save()
      options.onSent?.()
      await clearPage(entry)
    } catch (error) {
      if (error instanceof BatchRejected) {
        set({ rejected: { items: entry.items, errors: error.items } })
        await giveBack(entry)
        return
      }
      set({ error: (error as Error).message })
      // The hub refused it for good. With no answer, or a failing hub, it stays to be posted again.
      if (error instanceof ApiError && error.status < 500) await giveBack(entry)
    }
  }

  // Finishes what an earlier moment left open.
  async function settle() {
    for (const entry of [...entries]) {
      if (entry.state === "unsent") {
        set({ error: null })
        // A restart may have come between writing it down and taking it out of the box.
        await reply.clear(entry.reply)
        await post(entry)
      } else if (entry.state === "restoring") await giveBack(entry)
      else {
        await clearPage(entry)
        const over = Date.parse(entry.holdUntil ?? "") + KEEP_MS < now()
        if (entry.cleared && over) drop(entry)
      }
    }
  }

  async function send() {
    await settle()
    // An older send still waits: the new drafts stay where they are.
    if (unsent()) return
    set({ error: null, rejected: null })
    const [theirs, mine] = [await page.take(), await reply.take()]
    for (const taken of [theirs, mine]) {
      if (!taken) return set({ error: "The page did not answer. Nothing was sent." })
      if ("refused" in taken) return set({ error: taken.refused })
    }
    const from = (theirs as { drafts: Part }).drafts
    const text = (mine as { drafts: Part }).drafts
    const items = batchItems({ ...EMPTY_DRAFTS, ...from, ...text })
    if (items.length === 0) return
    const entry: Entry = { id: newBatchId(now()), items, page: from, reply: text, state: "unsent" }
    entries = [...entries, entry]
    save()
    await reply.clear(text)
    await post(entry)
  }

  const busy = async (job: () => Promise<void>) => {
    set({ sending: true })
    try {
      await job()
    } finally {
      set({ sending: false })
    }
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    // A second tap while one is under way does nothing.
    send: () => (store.getSnapshot().sending ? Promise.resolve() : busy(() => run(send))),
    // On opening, coming back to the front or online, and when the page is loaded anew.
    flush: () => (entries.length ? busy(() => run(settle)) : Promise.resolve()),
    undo: (id: string) =>
      run(async () => {
        set({ error: null })
        try {
          await transport.undoBatch(id)
        } catch (error) {
          return set({ error: (error as Error).message })
        }
        const entry = entries.find((e) => e.id === id)
        if (entry) await giveBack(entry)
      }),
    // Asks the hub to deliver again what it could not.
    async redeliver(ids: string[]) {
      set({ error: null })
      try {
        for (const id of ids) await transport.retryBatch(id)
      } catch (error) {
        set({ error: (error as Error).message })
      }
    },
  }
}

export type Sender = ReturnType<typeof createSender>

// A side whose drafts are in this process.
export function localSide(
  drafts: {
    take(): Part
    removeSent(sent: Part): void
    restore(sent: Part): void
  },
  refused: () => string | null = () => null,
): DraftSide {
  return {
    async take() {
      const why = refused()
      return why ? { refused: why } : { drafts: drafts.take() }
    },
    async clear(sent) {
      drafts.removeSent(sent)
      return true
    },
    async restore(sent) {
      drafts.restore(sent)
      return true
    },
  }
}
