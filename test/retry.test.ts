import { describe, expect, test } from "bun:test"
import type { RequestView, SentSend } from "@threadwrangler/contract"
import { onlyNoListener } from "@threadwrangler/contract"
import {
  composerModel,
  createDraftStore,
  createRequestActions,
  createSender,
  localSide,
  pagePart,
  pageState,
  replyPart,
  replyView,
  retryOutcome,
  type SenderState,
  type StoragePort,
} from "@threadwrangler/core"

const memory = (): StoragePort => {
  const map = new Map<string, string>()
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) }
}

function sender(retryBatch: (id: string) => Promise<void>) {
  const drafts = createDraftStore("ws", memory())
  return createSender({
    thread: "ws",
    storage: memory(),
    transport: { retryBatch, postBatch: async () => never(), undoBatch: async () => {} },
    page: localSide({ ...drafts, take: () => pagePart(drafts.getSnapshot()) }),
    reply: localSide({ ...drafts, take: () => replyPart(drafts.getSnapshot()) }),
    now: () => 1000,
  })
}
const never = () => new Promise<never>(() => {})

describe("a Retry is seen to happen", () => {
  test("it is busy until the result has been read, and a second tap does nothing", async () => {
    let calls = 0
    let read = () => {}
    const s = sender(async () => void calls++)
    const first = s.redeliver(["b1"], () => new Promise<void>((done) => (read = done)))
    await Bun.sleep(0)
    await s.redeliver(["b1"])
    expect(s.getSnapshot()).toMatchObject({ retrying: true, triedAt: null })
    expect(calls).toBe(1)

    read()
    await first
    expect(s.getSnapshot()).toMatchObject({ retrying: false, triedAt: 1000 })
  })

  test("a post whose answer was lost does not stop the stored send being retried", async () => {
    const retried: string[] = []
    const s = sender(async (id) => void retried.push(id))
    void s.send()
    await s.redeliver(["b1"])
    expect(retried).toEqual(["b1"])
  })

  test("a request that fails says why", async () => {
    const s = sender(async () => {
      throw new Error("The server did not answer.")
    })
    await s.redeliver(["b1"])
    const { retrying: busy, triedAt: at, error } = s.getSnapshot()
    expect(retryOutcome({ busy, at }, "delivered", error)).toEndWith(
      "Still not delivered. The server did not answer.",
    )
  })
})

describe("a send that only waits for an agent to subscribe", () => {
  const waiting = { id: "b1", state: "undelivered", noListener: true, ackedAt: null } as SentSend

  test("has nothing to retry, unless another send does", () => {
    expect(onlyNoListener([waiting])).toBe(true)
    expect(onlyNoListener([waiting, { ...waiting, id: "b2", noListener: false }])).toBe(false)
  })

  test("leaves the composer free to lead on", () => {
    const page = pageState({
      counts: {
        answers: 0,
        approvals: 0,
        rejections: 0,
        skips: 0,
        marked: 0,
        done: 0,
        left: 0,
        comments: 0,
        reply: false,
      },
      sends: [waiting],
      finished: false,
      open: 0,
      clear: false,
      next: null,
      hidden: false,
      uploading: false,
    })
    const view = replyView(
      { page, uploads: [], problem: null } as never,
      { unsent: false, outgoing: [], error: null, retrying: false } as unknown as SenderState,
      false,
    )
    expect(view?.failed).toBe(false)
    expect(view?.model).toEqual(
      composerModel({
        open: 0,
        counts: { ...page.counts, reply: false },
        finished: false,
        failed: false,
        sent: false,
        next: null,
        clear: false,
      }),
    )
  })
})

describe("a start-thread request's Retry", () => {
  const request = { id: "req_1" } as RequestView

  test("is busy until Home has been read again", async () => {
    let read = () => {}
    const actions = createRequestActions({ retryRequest: async () => {} }, { notify: () => 0 })
    const done = actions.retry(request, () => new Promise<void>((ok) => (read = ok)))
    await Bun.sleep(0)
    expect(actions.getSnapshot().req_1).toEqual({ busy: true, at: null })

    read()
    expect(await done).toBe(true)
    expect(actions.getSnapshot().req_1?.busy).toBe(false)
    expect(actions.getSnapshot().req_1?.at).not.toBeNull()
  })
})
