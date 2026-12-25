import { describe, expect, test } from "bun:test"
import {
  ApiError,
  BatchRejected,
  createDraftStore,
  createSender,
  type DraftSide,
  localSide,
  pagePart,
  replyPart,
  SendUnanswered,
  type StoragePort,
  type TransportPort,
} from "@threadwrangler/core"

function memory(): StoragePort {
  const map = new Map<string, string>()
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) }
}

// A hub that stores batches by id, and can lose its answer or refuse.
function hub() {
  const stored = new Map<string, string>()
  const posts: { id: string; items: unknown }[] = []
  const fail: Error[] = []
  let during: () => void = () => {}
  const transport: Pick<TransportPort, "postBatch" | "undoBatch" | "retryBatch"> = {
    async postBatch(_ws, items, id) {
      posts.push({ id, items: JSON.parse(JSON.stringify(items)) })
      during()
      const error = fail.shift()
      if (error instanceof SendUnanswered) stored.set(id, JSON.stringify(items))
      if (error) throw error
      stored.set(id, JSON.stringify(items))
      return { batch: id, holdUntil: new Date(Date.now() + 5000).toISOString(), holdMs: 5000 }
    },
    async undoBatch(id) {
      stored.delete(id)
    },
    async retryBatch() {},
  }
  return {
    transport,
    stored,
    posts,
    fail,
    meanwhile(job: () => void) {
      during = job
    },
  }
}

// The page's half and the reply's half: in one store (the web) or in two (the app).
function rig(split: boolean, server = hub()) {
  const storage = memory()
  const pageStorage = split ? memory() : storage
  const state = { reachable: true, goneAfterTake: false }
  const boot = () => {
    const page = createDraftStore("ws", pageStorage)
    const reply = split ? createDraftStore("ws", storage) : page
    const half = (store: typeof page, take: typeof pagePart | typeof replyPart) =>
      localSide({
        take: () => take(store.getSnapshot()),
        removeSent: store.removeSent,
        restore: store.restore,
      })
    const near = half(page, pagePart)
    // The page as the app reaches it: it can be gone.
    const remote: DraftSide = {
      take: async () => {
        if (!state.reachable) return null
        const taken = await near.take()
        if (state.goneAfterTake) state.reachable = false
        return taken
      },
      clear: async (sent) => state.reachable && near.clear(sent),
      restore: async (sent) => state.reachable && near.restore(sent),
    }
    const sender = createSender({
      thread: "ws",
      storage,
      transport: server.transport,
      page: remote,
      reply: half(reply, replyPart),
    })
    return { page, reply, sender }
  }
  return { boot, state, server }
}

function fill({ page, reply }: ReturnType<ReturnType<typeof rig>["boot"]>) {
  page.pick("ask", "a", false, undefined, "v1")
  page.startCompose("note", "quoted")
  page.setComposeText("a comment")
  page.addComment()
  reply.setReply("thanks")
}

for (const split of [false, true]) {
  describe(split ? "a send with two owners" : "a send with one owner", () => {
    test("posts everything once and leaves nothing behind", async () => {
      const r = rig(split)
      const app = r.boot()
      fill(app)
      await app.sender.send()
      expect(r.server.posts).toHaveLength(1)
      expect(app.page.take()).toMatchObject({ answers: {}, comments: [] })
      expect(app.reply.getSnapshot().reply).toBe("")
    })

    test("keeps what is added or changed while it posts", async () => {
      const r = rig(split)
      const app = r.boot()
      fill(app)
      r.server.meanwhile(() => {
        app.page.pick("ask", "b", false, undefined, "v1")
        app.page.pick("later", "x", false)
        app.reply.setReply("and more")
      })
      await app.sender.send()
      expect(Object.keys(app.page.getSnapshot().answers).sort()).toEqual(["ask", "later"])
      expect(app.page.getSnapshot().comments).toEqual([])
      expect(app.reply.getSnapshot().reply).toBe("and more")
    })

    test("a lost answer posts the same id and items again, also after a restart", async () => {
      const r = rig(split)
      const app = r.boot()
      fill(app)
      r.server.fail.push(new SendUnanswered())
      await app.sender.send()
      expect(app.sender.getSnapshot().unsent).toBe(true)
      app.page.pick("later", "x", false)

      const again = r.boot()
      expect(again.sender.getSnapshot().unsent).toBe(true)
      await again.sender.flush()
      expect(r.server.posts).toHaveLength(2)
      expect(r.server.posts[1]).toEqual(r.server.posts[0] as never)
      expect(r.server.stored.size).toBe(1)
      expect(Object.keys(again.page.getSnapshot().answers)).toEqual(["later"])
    })

    test("a refused send puts both halves back, old text before what is new", async () => {
      const r = rig(split)
      const app = r.boot()
      fill(app)
      r.server.meanwhile(() => app.reply.setReply("new words"))
      r.server.fail.push(new BatchRejected([{ index: 0, error: "changed" }]))
      await app.sender.send()
      expect(app.sender.getSnapshot().rejected?.errors).toHaveLength(1)
      expect(app.reply.getSnapshot().reply).toBe("thanks\nnew words")
      expect(app.page.getSnapshot().comments).toHaveLength(1)
      expect(app.page.getSnapshot().answers.ask?.choice).toEqual(["a"])
    })

    test("Undo after new typing restores both and loses neither", async () => {
      const r = rig(split)
      const app = r.boot()
      fill(app)
      await app.sender.send()
      app.reply.setReply("since")
      app.page.pick("ask", "b", false, undefined, "v1")
      await app.sender.undo(r.server.posts[0]?.id as string)
      expect(app.reply.getSnapshot().reply).toBe("thanks\nsince")
      expect(app.page.getSnapshot().answers.ask?.choice).toEqual(["b"])
      expect(app.page.getSnapshot().comments).toHaveLength(1)
    })
  })
}

test("a restart between writing a send down and emptying the box does not leave it there", async () => {
  const r = rig(true)
  const app = r.boot()
  fill(app)
  r.server.fail.push(new SendUnanswered())
  await app.sender.send()
  app.reply.setReply("thanks")
  const again = r.boot()
  await again.sender.flush()
  expect(again.reply.getSnapshot().reply).toBe("")
})

test("one owner and two build the same batch", async () => {
  const sent = []
  for (const split of [false, true]) {
    const r = rig(split)
    const app = r.boot()
    fill(app)
    await app.sender.send()
    sent.push(r.server.posts[0]?.items)
  }
  expect(sent[1]).toEqual(sent[0])
})

describe("the page gone or reloaded", () => {
  test("before the send: nothing is sent and everything is kept", async () => {
    const r = rig(true)
    const app = r.boot()
    fill(app)
    r.state.reachable = false
    await app.sender.send()
    expect(r.server.posts).toEqual([])
    expect(app.reply.getSnapshot().reply).toBe("thanks")
    expect(app.sender.getSnapshot().error).toContain("Nothing was sent")
  })

  test("as it is cleared: its drafts leave once it is back, even after a restart", async () => {
    const r = rig(true)
    const app = r.boot()
    fill(app)
    r.state.goneAfterTake = true
    await app.sender.send()
    expect(app.page.getSnapshot().comments).toHaveLength(1)
    r.state.goneAfterTake = false
    r.state.reachable = true
    const again = r.boot()
    await again.sender.flush()
    expect(again.page.getSnapshot().comments).toEqual([])
    expect(r.server.posts).toHaveLength(1)
  })

  test("during Undo: its drafts come back once it is back", async () => {
    const r = rig(true)
    const app = r.boot()
    fill(app)
    await app.sender.send()
    r.state.reachable = false
    await app.sender.undo(r.server.posts[0]?.id as string)
    expect(app.reply.getSnapshot().reply).toBe("thanks")
    r.state.reachable = true
    await app.sender.flush()
    expect(app.page.getSnapshot().comments).toHaveLength(1)
    expect(app.reply.getSnapshot().reply).toBe("thanks")
  })

  test("a failing hub keeps the send, a refusal for good gives it back", async () => {
    const r = rig(true)
    const app = r.boot()
    fill(app)
    r.server.fail.push(new ApiError("broken", 502), new ApiError("undone", 409))
    await app.sender.send()
    expect(app.sender.getSnapshot().unsent).toBe(true)
    await app.sender.flush()
    expect(app.sender.getSnapshot().unsent).toBe(false)
    expect(app.reply.getSnapshot().reply).toBe("thanks")
  })

  test("an answer tapped as Send is pressed goes with it", async () => {
    const r = rig(true)
    const app = r.boot()
    app.page.pick("ask", "a", false)
    const sending = app.sender.send()
    await sending
    expect(r.server.posts[0]?.items).toEqual([{ kind: "answer", block: "ask", choice: ["a"] }])
  })
})
