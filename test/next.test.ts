import { describe, expect, test } from "bun:test"
import type { HomeEntry } from "@threadwrangler/contract"
import { nextThread } from "@threadwrangler/core"
import { clearNotices, current, dismiss, notify, queued } from "../src/ui/snackbar.ts"

// Only the fields nextThread reads: the thread, the turn that decides needs-you, the count
// and the first question.
function entry(id: string, owner: string | null, needs: boolean): HomeEntry {
  return {
    thread: { id, title: `Title ${id}`, owner, state: "active" },
    turn: { turn: needs ? "you" : "agent", since: null },
    needsYou: needs ? 2 : 0,
    changes: { opened: true, fresh: 0, updated: 0 },
    question: needs ? `Question ${id}?` : null,
  } as unknown as HomeEntry
}

const named = (id: string) => ({
  id,
  title: `Title ${id}`,
  needs: 2,
  question: `Question ${id}?`,
})

describe("nextThread", () => {
  const entries = [
    entry("a", "ses_1", true),
    entry("b", "ses_1", false),
    entry("c", "ses_2", true),
    entry("d", "ses_1", true),
  ]

  test("picks the first thread that needs you, in Home's order", () => {
    expect(nextThread(entries, [], "x")).toEqual(named("a"))
  })

  test("skips the thread you are on", () => {
    expect(nextThread(entries, [], "a")).toEqual(named("c"))
  })

  test("honours the session filter", () => {
    expect(nextThread(entries, ["ses_2"], "x")).toEqual(named("c"))
    expect(nextThread(entries, ["ses_1"], "a")).toEqual(named("d"))
  })

  test("is null when nothing else needs you", () => {
    expect(nextThread(entries, ["ses_2"], "c")).toBeNull()
    expect(nextThread([entry("b", null, false)], [], "x")).toBeNull()
  })
})

describe("the notice queue", () => {
  test("shows one notice at a time and queues the rest in order", () => {
    clearNotices()
    const first = notify({ text: "one" })
    const second = notify({ text: "two" })
    expect(current()?.text).toBe("one")
    expect(queued()).toBe(1)
    dismiss(first)
    expect(current()?.id).toBe(second)
    dismiss(second)
    expect(current()).toBeNull()
  })
})
