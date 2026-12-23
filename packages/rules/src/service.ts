// The "you answered" path over a storage port: a reply is stored as a batch, held, then routed to
// one subscriber, who is told with ids only and reads it with responses(). Everything that matters
// is in the store, so a restart loses nothing: subscriptions expire instead of being trusted, and
// calling routeDue() again is harmless.
import {
  type Batch,
  type BatchReceipt,
  type CreateWorkstreamBody,
  isBatchId,
  isWorkstreamId,
  newBatchId,
  type ReplyBatchBody,
  type Response,
  type Workstream,
} from "@status-hub/contract"
import { type AnswersRead, readAnswers } from "./answers.ts"
import { HubError, notFound } from "./errors.ts"
import type { AnswerStore } from "./ports.ts"
import { chooseListener } from "./routing.ts"

export type ServiceOptions = {
  holdMs?: number
  // A subscription not heard from for this long no longer gets batches.
  subscriptionTtlMs?: number
  now?: () => Date
}

export type AnswersService = ReturnType<typeof createAnswersService>

export function createAnswersService(store: AnswerStore, options: ServiceOptions = {}) {
  const { holdMs = 5000, subscriptionTtlMs = 60_000, now = () => new Date() } = options
  const changes = new Set<(change: { workstream: string }) => void>()
  const changed = (workstream: string) => {
    for (const listener of changes) listener({ workstream })
  }

  const get = (id: string): Workstream => {
    const found = store.workstream(id)
    if (!found) throw notFound(`workstream "${id}"`)
    return found
  }

  const listening = (workstream: string) => {
    const oldest = new Date(now().getTime() - subscriptionTtlMs).toISOString()
    const live = store.subscriptions(workstream).filter((s) => s.seenAt >= oldest)
    return [...new Set(live.map((s) => s.session))]
  }

  const nextSeq = (workstream: string) =>
    Math.max(0, ...store.batches(workstream).map((b) => b.seq)) + 1

  // Routes every batch whose hold is over. Safe to run any number of times.
  const routeDue = (): void => {
    const at = now().toISOString()
    for (const batch of store.openBatches()) {
      if (batch.state === "held" && batch.holdUntil > at) continue
      const sessions = listening(batch.workstream)
      // Already routed to a subscriber that is still there: leave it alone.
      if (batch.state === "sent" && sessions.includes(batch.listener ?? "")) continue
      const listener = chooseListener(sessions, get(batch.workstream).owner)
      if (listener !== undefined) {
        const wake = { delivered: true, via: "event" as const }
        // Moved to another subscriber: a new number, or it sits behind that one's cursor.
        const seq = batch.state === "sent" ? nextSeq(batch.workstream) : batch.seq
        store.putBatch({ ...batch, seq, state: "sent", listener, wake, sentAt: at })
      } else if (batch.state === "held") {
        const wake = { delivered: false, reason: "no agent is listening" }
        store.putBatch({ ...batch, state: "undelivered", wake })
      } else continue
      changed(batch.workstream)
    }
  }

  return {
    get,
    list: () => store.workstreams(),
    routeDue,

    // When the next hold ends, for an alarm.
    nextDue(): number | undefined {
      const held = store.openBatches().filter((b) => b.state === "held")
      return held.length ? Math.min(...held.map((b) => Date.parse(b.holdUntil))) : undefined
    },

    create({ id, title }: CreateWorkstreamBody, owner: string | null): Workstream {
      if (!isWorkstreamId(id)) throw new HubError(`"${id}" is not a workstream id`)
      if (!title.trim()) throw new HubError("send a title")
      if (store.workstream(id)) throw new HubError(`workstream "${id}" already exists`, 409)
      const at = now().toISOString()
      const workstream: Workstream = {
        id,
        title,
        state: "active",
        summary: "",
        owner,
        createdBy: owner,
        createdAt: at,
        updatedAt: at,
      }
      store.insertWorkstream(workstream)
      return workstream
    },

    // A repeat with the same batch id and items returns the stored batch: nothing is sent twice.
    reply(workstream: string, body: ReplyBatchBody): BatchReceipt {
      get(workstream)
      const { id: clientId, items } = body
      if (clientId !== undefined && !isBatchId(clientId)) {
        throw new HubError(`"${clientId}" is not a batch id (a ULID)`)
      }
      if (items.length === 0 || items.some((i) => i.kind !== "reply" || !i.text?.trim())) {
        throw new HubError("send reply items with text")
      }
      const digest = JSON.stringify(items)
      const known = clientId ? store.batch(clientId) : undefined
      if (known) {
        if (known.workstream !== workstream || known.digest !== digest) {
          throw new HubError(`batch "${known.id}" was already sent with other content`, 409)
        }
        return { batch: known.id, holdUntil: known.holdUntil }
      }
      const at = now()
      const id = clientId ?? newBatchId(at.getTime())
      const batch: Batch = {
        id,
        workstream,
        seq: nextSeq(workstream),
        at: at.toISOString(),
        holdUntil: new Date(at.getTime() + holdMs).toISOString(),
        state: "held",
        items: items.length,
        prompt: "",
        wake: null,
        digest,
        responses: items.map((item, index) => ({
          type: "response",
          id: `${id}-${index}`,
          at: at.toISOString(),
          workstream,
          batch: id,
          block: null,
          kind: "reply",
          text: item.text,
        })),
      }
      store.putBatch(batch)
      changed(workstream)
      return { batch: id, holdUntil: batch.holdUntil }
    },

    // The answers past their hold, oldest first. Reading them is the pickup.
    responses(workstream: string): Response[] {
      get(workstream)
      routeDue()
      const ready = store.batches(workstream).filter((b) => b.state !== "held")
      const at = now().toISOString()
      for (const batch of ready) {
        if (batch.pickedAt) continue
        const wake = batch.wake?.delivered
          ? batch.wake
          : { delivered: true, via: "pickup" as const }
        store.putBatch({ ...batch, state: "sent", wake, pickedAt: at })
      }
      return ready.sort((a, b) => a.seq - b.seq).flatMap((b) => b.responses)
    },

    async listen(id: string, workstream: string, session = ""): Promise<void> {
      get(workstream)
      store.putSubscription({ id, workstream, session, seenAt: now().toISOString() })
      routeDue()
    },

    async unlisten(id: string): Promise<void> {
      store.dropSubscription(id)
      routeDue()
    },

    listenerIds: (workstream: string): string[] => store.subscriptions(workstream).map((s) => s.id),

    subscribe(listener: (change: { workstream: string }) => void): () => void {
      changes.add(listener)
      return () => changes.delete(listener)
    },

    async answersAfter(
      workstream: string,
      session: string,
      cursor: string | null,
      opts: { maxEvents?: number; maxAgeMs?: number } = {},
    ): Promise<AnswersRead> {
      get(workstream)
      store.touchSubscriptions(workstream, session, now().toISOString())
      routeDue()
      return readAnswers(store.batches(workstream), {
        workstream,
        listener: session,
        cursor,
        now: now(),
        ...opts,
      })
    },
  }
}
