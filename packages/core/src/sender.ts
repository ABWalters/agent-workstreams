// Send, Undo and Retry for one thread, over a saved outbox. A send is written down with its id
// and its exact items, shown as sent and taken out of the drafts, and only then posted, so a lost
// answer or a restart posts the same batch again. The drafts leave only as they were sent, and come
// back on Undo or when the hub refuses them.
import { type BatchItem, newBatchId, type SentSend } from "@threadwrangler/contract"
import { batchItems, EMPTY_DRAFTS, type Part } from "./draft-batch.ts"
import { asSend } from "./outgoing.ts"
import type { StoragePort } from "./ports.ts"
import { createStore } from "./store.ts"
import { ApiError, BatchRejected, type ItemError, type TransportPort } from "./transport.ts"
import { sentWhat, type Tray, type TrayEntry } from "./tray.ts"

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
  // "cancel": given back by Undo, but the hub may still have it and must be told.
  state: "unsent" | "sent" | "restoring" | "cancel"
  at: number
  // When the ring is empty, and its whole length.
  until: number
  ms: number
  // A post went unanswered.
  failed?: boolean
  undone?: boolean
  // The hub has answered a post of it, so "not found" means it is gone.
  answered?: boolean
  // The page no longer holds what was sent.
  cleared?: boolean
  // The reply's half is back already.
  replied?: boolean
}

export type SenderState = {
  // The drafts are being taken: a second tap does nothing.
  sending: boolean
  // A send the hub has not answered: Retry posts it again.
  unsent: boolean
  error: string | null
  // A Retry the user asked for, and when the last one ended.
  retrying: boolean
  triedAt: number | null
  rejected: { items: BatchItem[]; errors: ItemError[] } | null
  // Sends shown before the hub's page has them, and ids taken back that it may still show.
  outgoing: SentSend[]
  gone: string[]
}

// An entry is kept this long after its hold, for an Undo tapped at the last moment.
const KEEP_MS = 60_000
// How soon an Undo is repeated while its post may still arrive: well within any hold.
const SOON_MS = 1000

export const outboxKey = (thread: string) => `threadwrangler:outbox:${thread}`

export function createSender(options: {
  thread: string
  // The thread's title, for the snackbar away from its page.
  title?: () => string
  storage: StoragePort
  transport: Pick<TransportPort, "postBatch" | "undoBatch" | "retryBatch">
  page: DraftSide
  reply: DraftSide
  tray?: Tray
  now?: () => number
  // Sent, as the user sees it: before the hub has answered.
  onSent?: () => void
  // How often an unanswered send is posted again; off when 0.
  retryMs?: number
}) {
  const { thread, storage, transport, page, reply, tray } = options
  const now = options.now ?? Date.now
  const key = outboxKey(thread)
  let entries = load()
  const gone = new Set<string>()
  const store = createStore<SenderState>({
    sending: false,
    ...view(),
    error: null,
    retrying: false,
    triedAt: null,
    rejected: null,
  })
  const set = (patch: Partial<SenderState>) =>
    store.set({ ...store.getSnapshot(), ...patch, ...view() })

  function view() {
    const open = entries.filter((e) => !e.undone && (e.state === "unsent" || e.state === "sent"))
    return {
      unsent: open.some((e) => e.state === "unsent" && e.failed && e.until <= now()),
      outgoing: open
        .filter((e) => e.state === "unsent" || e.until > now())
        .map((e) => asSend(thread, e, now())),
      gone: [...gone],
    }
  }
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

  const shown = (entry: Entry): TrayEntry => ({
    id: entry.id,
    kind: "batch",
    thread,
    title: options.title?.() || thread,
    what: sentWhat(entry.items),
    count: entry.items.length,
    at: entry.at,
    until: entry.until,
    ms: entry.ms,
    state: entry.failed ? "unsent" : "held",
  })

  // Two queues, so an Undo never waits behind a post: one for the drafts, one for posting.
  const queue = () => {
    let last: Promise<unknown> = Promise.resolve()
    return <T>(job: () => Promise<T>): Promise<T> => {
      const next = last.then(job)
      last = next.catch(() => {})
      return next
    }
  }
  const run = queue()
  const posting = queue()

  async function giveBack(entry: Entry) {
    entry.state = "restoring"
    save()
    // Once only: what is done with the text afterwards is the user's.
    if (!entry.replied) {
      entry.replied = await reply.restore(entry.reply)
      save()
    }
    if (!((await page.restore(entry.page)) && entry.replied)) return
    if (!entry.undone) return drop(entry)
    entry.state = "cancel"
    save()
  }

  async function clearPage(entry: Entry) {
    if (entry.cleared || !(await page.clear(entry.page))) return
    entry.cleared = true
    save()
  }

  const late = (entry: Entry) => {
    tray?.fail(entry.id, "late")
    gone.delete(entry.id)
    drop(entry)
  }

  // Tells the hub of an Undo made before it had answered the send.
  async function cancel(entry: Entry) {
    try {
      await transport.undoBatch(entry.id)
    } catch (error) {
      if (!(error instanceof ApiError)) return again()
      if (error.status === 409) return late(entry)
      if (error.status !== 404) return again()
      // An unanswered post may still arrive after this, so ask again for a while.
      if (!entry.answered && now() < entry.until + KEEP_MS) return again(SOON_MS)
    }
    if (entry.state === "cancel") drop(entry)
  }

  async function post(entry: Entry) {
    const started = now()
    try {
      const batch = await transport.postBatch(thread, entry.items, entry.id)
      entry.answered = true
      if (entry.undone) return await cancel(entry)
      // Posted again after its ring ran out: it has a new one, and a new snackbar.
      const again = entry.failed || entry.until <= started
      entry.state = "sent"
      entry.failed = false
      entry.ms = batch.holdMs
      entry.until = started + batch.holdMs
      if (again) entry.at = started
      tray?.learnHold(batch.holdMs)
      if (again) tray?.put(shown(entry))
      else tray?.patch(entry.id, { until: entry.until, ms: entry.ms })
      save()
    } catch (error) {
      // It may have been stored all the same.
      if (entry.undone) return await cancel(entry)
      if (error instanceof BatchRejected) {
        set({ rejected: { items: entry.items, errors: error.items } })
        tray?.fail(entry.id, "refused", "Not sent. A question changed.")
        return await giveBack(entry)
      }
      set({ error: (error as Error).message })
      // The hub refused it for good. With no answer, or a failing hub, it stays to be posted again.
      if (error instanceof ApiError && error.status < 500) {
        tray?.fail(entry.id, "refused", `Not sent. ${error.message}`)
        return await giveBack(entry)
      }
      entry.failed = true
      tray?.patch(entry.id, { state: "unsent" })
      save()
      // The card changes only once the ring has run out.
      if (entry.until > now()) setTimeout(() => set({}), entry.until - now())
      again()
    }
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  function again(ms = options.retryMs) {
    if (!options.retryMs) return
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), ms)
  }

  // Posts what waits, oldest first. Nothing goes past one the hub has not answered.
  const drain = () =>
    posting(async () => {
      for (const entry of entries.filter((e) => e.state === "unsent")) {
        if (entry.undone || entry.state !== "unsent") continue
        set({ error: null })
        await post(entry)
        if (entry.state === "unsent" && !entry.undone) return
      }
    })

  // Finishes what an earlier moment left open, apart from posting.
  async function settle() {
    for (const entry of [...entries]) {
      if (entry.state === "restoring") await giveBack(entry)
      if (entry.state === "cancel") await cancel(entry)
      else if (entry.state === "unsent") {
        // A restart may have come between writing it down and taking it out of the box.
        await reply.clear(entry.reply)
        await clearPage(entry)
      } else if (entry.state === "sent") {
        await clearPage(entry)
        if (entry.cleared && entry.until + KEEP_MS < now()) drop(entry)
      }
    }
  }

  async function take() {
    await settle()
    set({ error: null, rejected: null, triedAt: null })
    const [theirs, mine] = [await page.take(), await reply.take()]
    for (const taken of [theirs, mine]) {
      if (!taken) return set({ error: "The page did not answer. Nothing was sent." })
      if ("refused" in taken) return set({ error: taken.refused })
    }
    const from = (theirs as { drafts: Part }).drafts
    const text = (mine as { drafts: Part }).drafts
    const items = batchItems({ ...EMPTY_DRAFTS, ...from, ...text })
    if (items.length === 0) return
    const at = now()
    const ms = tray?.holdMs() ?? 0
    const entry: Entry = {
      id: newBatchId(at),
      items,
      page: from,
      reply: text,
      state: "unsent",
      at,
      until: at + ms,
      ms,
    }
    entries = [...entries, entry]
    save()
    tray?.put(shown(entry))
    await reply.clear(text)
    await clearPage(entry)
    options.onSent?.()
  }

  async function send() {
    if (store.getSnapshot().sending) return
    set({ sending: true })
    try {
      await run(take)
    } finally {
      set({ sending: false })
    }
    await drain()
  }

  async function flush() {
    if (!entries.length) return
    await run(settle)
    await drain()
  }

  async function undo(id: string) {
    set({ error: null })
    const entry = entries.find((e) => e.id === id)
    if (!entry || entry.undone) return
    // The hub has it: only its answer says the send can still be taken back.
    if (entry.state === "sent") {
      try {
        await transport.undoBatch(id)
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) return late(entry)
        return set({ error: (error as Error).message })
      }
    } else if (entry.state !== "unsent") return
    // Before an answer, everything comes back at once and the hub is told when it can be.
    const unanswered = entry.state === "unsent"
    entry.undone = unanswered
    gone.add(id)
    tray?.remove(id)
    await run(() => giveBack(entry))
    if (unanswered) await cancel(entry)
  }

  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    send,
    // On opening, coming back to the front or online, and when the page is loaded anew.
    flush,
    undo,
    // Retry: posts what the hub has not had, else asks it to deliver these again. `after` reads
    // the result, so `retrying` ends only once the client can show it.
    async redeliver(ids: string[], after?: () => unknown) {
      if (store.getSnapshot().retrying) return
      set({ error: null, retrying: true })
      try {
        // Both: a post whose answer was lost is stored, and posting it again delivers nothing.
        if (entries.some((e) => e.state === "unsent")) await flush()
        for (const id of ids) await transport.retryBatch(id)
        await after?.()
      } catch (error) {
        set({ error: (error as Error).message })
      } finally {
        set({ retrying: false, triedAt: now() })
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
