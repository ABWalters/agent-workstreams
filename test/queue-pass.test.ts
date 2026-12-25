import { describe, expect, test } from "bun:test"
import type { HomeEntry } from "@threadwrangler/contract"
import { createQueue, nextThread } from "@threadwrangler/core"

type Is = "needs" | "agent" | "unread" | "read"

const entry = (id: string, is: Is, at: number, server?: string) =>
  ({
    thread: {
      id,
      title: id,
      owner: "ses_1",
      state: is === "unread" || is === "read" ? "finished" : "active",
      updatedAt: `2026-12-25T${String(at).padStart(2, "0")}:00:00Z`,
    },
    turn: { turn: is === "needs" ? "you" : "agent", since: null },
    needsYou: is === "needs" ? 1 : 0,
    question: null,
    changes: { opened: true, fresh: is === "unread" ? 1 : 0, updated: 0 },
    ...(server ? { server } : {}),
  }) as unknown as HomeEntry & { server?: string }

// Read once shown, and archived once left.
const archived = (e: HomeEntry) => ({
  ...e,
  thread: { ...e.thread, archived: { at: "", reason: "" } },
  changes: { opened: true, fresh: 0, updated: 0 },
})

describe("the queue: what waits on you, then unread finished", () => {
  const all = [
    entry("done", "unread", 12, "a"),
    entry("plan", "needs", 11, "a"),
    entry("work", "agent", 10, "a"),
    entry("old", "read", 9, "a"),
    entry("done", "unread", 8, "b"),
    entry("plan", "needs", 7, "b"),
  ]

  test("runs across servers, and Next goes on to the unread ones", () => {
    const queue = createQueue()
    expect(queue.around("a plan", all, [])).toEqual({ previous: "b done", next: "b plan" })
    expect(queue.around("b plan", all, [])).toEqual({ previous: "a plan", next: "a done" })
    expect(nextThread(all, [], "b plan")).toMatchObject({ server: "a", id: "plan" })
    const answered = all.filter((e) => e.thread.id !== "plan")
    expect(nextThread(answered, [], "b plan")).toMatchObject({ server: "a", id: "done" })
  })

  test("a finished thread leaves once read, and Previous still leads back to it", () => {
    const queue = createQueue()
    const [first, second] = [entry("one", "unread", 2), entry("two", "unread", 1)]
    queue.around("one", [first, second], [])
    const after = [second, archived(first)]
    expect(queue.around("two", after, [])).toEqual({ previous: "one", next: null })
    expect(nextThread(after, [], "two")).toBeNull()
    // Back on it, the way forward is still there.
    expect(queue.around("one", [archived(second), archived(first)], []).next).toBe("two")
    // Home ends the pass.
    queue.end()
    const home = [archived(second), archived(first)]
    expect(queue.around("two", home, [])).toEqual({ previous: null, next: null })
  })

  test("no dead end on a finished thread that was already read, or at the last one", () => {
    expect(createQueue().around("a old", all, [])).toEqual({
      previous: "a done",
      next: "b done",
    })
    expect(createQueue().around("b done", all, [])).toEqual({
      previous: "a done",
      next: "a plan",
    })
  })

  test("the walk outlives a page load", () => {
    const kept = new Map<string, string>()
    const storage = {
      get: (k: string) => kept.get(k) ?? null,
      set: (k: string, v: string) => void kept.set(k, v),
    }
    const [first, second] = [entry("one", "unread", 2), entry("two", "unread", 1)]
    createQueue(storage).around("one", [first, second], [])
    const after = [second, archived(first)]
    expect(createQueue(storage).around("two", after, []).previous).toBe("one")
  })
})
