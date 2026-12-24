import { describe, expect, test } from "bun:test"
import type { HomeEntry } from "@status-hub/contract"
import { createQueuePlace } from "@status-hub/core"

const entry = (id: string, needs: boolean, owner = "ses_1") =>
  ({
    workstream: { id, owner, state: "active" },
    turn: { turn: needs ? "you" : "agent", since: null },
  }) as unknown as HomeEntry

const all = [entry("a", true), entry("x", false), entry("b", true), entry("c", true, "ses_2")]

describe("the queue around a page", () => {
  test("steps through what needs you and stops at both ends", () => {
    expect(createQueuePlace("a")(all, [])).toEqual({ previous: null, next: "b" })
    expect(createQueuePlace("b")(all, [])).toEqual({ previous: "a", next: "c" })
    expect(createQueuePlace("c")(all, [])).toEqual({ previous: "b", next: null })
  })

  test("honours the session filter", () => {
    expect(createQueuePlace("b")(all, ["ses_1"])).toEqual({ previous: "a", next: null })
  })

  test("keeps your place once the page is answered, even if it moves up Home", () => {
    const around = createQueuePlace("b")
    around(all, [])
    const answered = [entry("b", false), ...all.filter((e) => e.workstream.id !== "b")]
    expect(around(answered, [])).toEqual({ previous: "a", next: "c" })
  })

  test("places a page that was never queued by its spot on Home", () => {
    expect(createQueuePlace("x")(all, [])).toEqual({ previous: "a", next: "b" })
    expect(createQueuePlace("gone")(all, [])).toEqual({ previous: null, next: "a" })
    expect(createQueuePlace("x")([entry("x", false)], [])).toEqual({ previous: null, next: null })
  })
})
