import { describe, expect, test } from "bun:test"
import type { HomeEntry } from "@threadwrangler/contract"
import { createQueue } from "@threadwrangler/core"

// One walk, around one page.
const around =
  (current: string, queue = createQueue()) =>
  (entries: HomeEntry[], sessions: string[]) =>
    queue.around(current, entries, sessions)

const entry = (id: string, needs: boolean, owner = "ses_1") =>
  ({
    thread: { id, owner, state: "active" },
    turn: { turn: needs ? "you" : "agent", since: null },
  }) as unknown as HomeEntry

const all = [entry("a", true), entry("x", false), entry("b", true), entry("c", true, "ses_2")]

describe("the queue around a page", () => {
  test("steps through what needs you and wraps at the ends", () => {
    expect(around("a")(all, [])).toEqual({ previous: "c", next: "b" })
    expect(around("b")(all, [])).toEqual({ previous: "a", next: "c" })
    expect(around("c")(all, [])).toEqual({ previous: "b", next: "a" })
  })

  test("honours the session filter", () => {
    expect(around("b")(all, ["ses_1"])).toEqual({ previous: "a", next: "a" })
  })

  test("keeps your place once the page is answered, even if it moves up Home", () => {
    const step = around("b")
    step(all, [])
    const answered = [entry("b", false), ...all.filter((e) => e.thread.id !== "b")]
    expect(step(answered, [])).toEqual({ previous: "a", next: "c" })
  })

  test("places a page that was never queued by its spot on Home", () => {
    expect(around("x")(all, [])).toEqual({ previous: "a", next: "b" })
    expect(around("gone")(all, [])).toEqual({ previous: "c", next: "a" })
    expect(around("x")([entry("x", false)], [])).toEqual({ previous: null, next: null })
  })
})
