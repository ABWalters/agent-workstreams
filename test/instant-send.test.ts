import { describe, expect, test } from "bun:test"
import {
  ApiError,
  createDraftStore,
  createSender,
  createStart,
  createTray,
  localSide,
  type Ports,
  replyPart,
  SendUnanswered,
  type StoragePort,
  type TransportPort,
} from "@status-hub/core"

// Sent at once, with a few seconds to undo: the outbox and the tray the snackbar reads.

function memory(): StoragePort {
  const map = new Map<string, string>()
  return { get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) }
}

// A hub whose answer to a post waits until the test lets it through.
function rig() {
  const storage = memory()
  const clock = { now: 1_800_000_000_000 }
  const now = () => clock.now
  const tray = createTray(storage, now)
  const stored = new Set<string>()
  const posts: string[] = []
  const deletes: string[] = []
  const net = { down: false, hang: null as Promise<void> | null, over: false, lost: false }
  const transport: Pick<TransportPort, "postBatch" | "undoBatch" | "retryBatch"> = {
    async postBatch(_ws, _items, id) {
      posts.push(id)
      await net.hang
      if (net.down) throw new SendUnanswered()
      stored.add(id)
      if (net.lost) throw new SendUnanswered()
      return { batch: id, holdUntil: "", holdMs: 5000 }
    },
    async undoBatch(id) {
      deletes.push(id)
      if (net.down) throw new TypeError("offline")
      if (net.over) throw new ApiError("already sent", 409)
      if (!stored.delete(id)) throw new ApiError("no batch", 404)
    },
    async retryBatch() {},
  }
  const drafts = createDraftStore("ws", storage)
  const side = localSide({
    take: () => replyPart(drafts.getSnapshot()),
    removeSent: drafts.removeSent,
    restore: drafts.restore,
  })
  const sender = createSender({
    workstream: "ws",
    title: () => "Offline maps",
    storage,
    transport,
    page: localSide({ take: () => ({}), removeSent() {}, restore() {} }),
    reply: side,
    tray,
    now,
  })
  const type = (text: string) => drafts.setReply(text)
  return { sender, tray, drafts, type, net, posts, deletes, stored, clock }
}

const hanging = () => {
  let release = () => {}
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe("a send", () => {
  test("is sent for the user before the hub answers", async () => {
    const r = rig()
    const hang = hanging()
    r.net.hang = hang.promise
    r.type("Coast first")
    const sending = r.sender.send()
    await tick()
    expect(r.drafts.getSnapshot().reply).toBe("")
    expect(r.sender.getSnapshot().outgoing).toMatchObject([{ state: "held" }])
    expect(r.tray.pill("ws")).toMatchObject({ text: "Sent a reply", action: "Undo" })
    expect(r.tray.pill(null)?.text).toBe("Sent to Offline maps")
    hang.release()
    await sending
  })

  test("Undo before the answer restores at once and takes it off the hub after", async () => {
    const r = rig()
    const hang = hanging()
    r.net.hang = hang.promise
    r.type("Coast first")
    const sending = r.sender.send()
    await tick()
    await r.sender.undo(r.posts[0] as string)
    expect(r.drafts.getSnapshot().reply).toBe("Coast first")
    expect(r.tray.pill("ws")).toBeNull()
    hang.release()
    await sending
    expect(r.stored.size).toBe(0)
    expect(r.sender.getSnapshot()).toMatchObject({ outgoing: [], unsent: false })
  })

  test("a second send has its own Undo, and the first comes back after it", async () => {
    const r = rig()
    r.type("one")
    await r.sender.send()
    r.clock.now += 1000
    r.type("two")
    await r.sender.send()
    const newest = r.tray.pill("ws")?.id as string
    expect(newest).toBe(r.posts[1] as string)
    await r.sender.undo(newest)
    expect(r.drafts.getSnapshot().reply).toBe("two")
    expect(r.tray.pill("ws")).toMatchObject({ id: r.posts[0], left: 4000 })
  })

  test("says nothing once the ring is empty", async () => {
    const r = rig()
    r.type("one")
    await r.sender.send()
    r.clock.now += 5000
    expect(r.tray.pill("ws")).toBeNull()
  })

  test("without a connection says so after the ring, and goes when it can", async () => {
    const r = rig()
    r.net.down = true
    r.type("one")
    await r.sender.send()
    expect(r.tray.pill("ws")?.action).toBe("Undo")
    r.clock.now += 5000
    // On its page the card says it; elsewhere the snackbar does.
    expect(r.tray.pill("ws")).toBeNull()
    expect(r.tray.pill(null)).toMatchObject({ text: "Not sent: Offline maps", action: "Open" })
    expect(r.drafts.getSnapshot().reply).toBe("")
    r.net.down = false
    await r.sender.flush()
    expect(r.stored.size).toBe(1)
    expect(r.tray.pill("ws")?.action).toBe("Undo")
  })

  test("an Undo that reaches the hub too late keeps it sent and says so", async () => {
    const r = rig()
    r.type("one")
    await r.sender.send()
    r.net.over = true
    await r.sender.undo(r.posts[0] as string)
    expect(r.drafts.getSnapshot().reply).toBe("")
    expect(r.tray.pill("ws")?.text).toBe("Too late to undo.")
  })
})

test("a message that starts a workstream is kept until the hub has it, under one id", async () => {
  const storage = memory()
  const posts: string[] = []
  const net = { down: true }
  const transport = {
    getSessions: async () => ({
      sessions: [{ id: "a", title: "Garden", status: "online" }],
      lastUsed: "a",
    }),
    postRequest: async ({ id }: { id: string }) => {
      posts.push(id)
      if (net.down) throw new SendUnanswered()
      return { holdMs: 5000 }
    },
  } as unknown as Ports["transport"]
  const first = createStart({ storage, transport }, { tray: createTray(storage) })
  await first.load()
  first.setText("Compare hoses")
  expect(first.submit()).toBe(true)
  expect(first.getSnapshot()).toMatchObject({ draft: { text: "" }, outgoing: [{ to: "a" }] })
  await first.flush()

  // The app was closed: the next one posts it again.
  net.down = false
  const tray = createTray(storage)
  await createStart({ storage, transport }, { tray }).flush()
  expect(new Set(posts).size).toBe(1)
  expect(tray.pill(null)).toMatchObject({ text: "Sent to Garden", action: "Undo" })
})

describe("Undo that overtakes its own post", () => {
  test("is repeated until the hub has it, even when the post's answer is lost", async () => {
    const r = rig()
    const gate = hanging()
    r.net.hang = gate.promise
    r.type("Stop")
    const sending = r.sender.send()
    await tick()
    const id = r.posts[0] as string
    await r.sender.undo(id) // Not found yet.
    // The hub stores it after all, and the answer is lost.
    r.net.lost = true
    gate.release()
    await sending
    await r.sender.flush()
    expect(r.stored.has(id)).toBe(false)
  })
})
