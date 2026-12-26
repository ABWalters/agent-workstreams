import { describe, expect, test } from "bun:test"
import type { HomeEntry } from "@threadwrangler/contract"
import {
  createQueue,
  createServersHome,
  nextInQueue,
  queueEntries,
  type ServerSource,
  threadKey,
} from "@threadwrangler/core"

const A = "https://a.example.com"
const B = "https://b.example.com"

const entry = (id: string, owner: string, hour: number): HomeEntry =>
  ({
    thread: {
      id,
      title: id,
      state: "active",
      summary: "",
      owner,
      updatedAt: `2026-12-25T${hour}:00:00Z`,
    },
    turn: { turn: "you", since: null },
    needsYou: 1,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: null,
    nudge: null,
  }) as HomeEntry

const session = (id: string, title: string) => ({
  id,
  title,
  directory: "",
  threadCount: 1,
  needsYouCount: 1,
})

function source(origin: string, name: string, home: HomeEntry[]): ServerSource {
  const read = {
    home,
    away: [],
    sessions: [session("garden", `Garden ${name}`), session("choir", `Choir ${name}`)],
    requests: [],
  }
  return {
    origin,
    name,
    signedIn: true,
    home: {
      getSnapshot: () => ({ read, offline: false, readAt: 1 }),
      subscribe: () => () => {},
      refresh: () => {},
    },
  }
}

// The same session ids on both servers, as two servers may have.
const sources = () => [
  source(A, "Alder", [entry("beds", "garden", 14), entry("songs", "choir", 13)]),
  source(B, "Birch", [entry("seeds", "garden", 12), entry("hall", "choir", 11)]),
]

function setup() {
  const map = new Map<string, string>()
  const storage = {
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => void map.set(k, v),
  }
  const home = createServersHome(storage)
  home.setSources(sources())
  const shown = () => home.getSnapshot().shown.map((e) => e.thread.id)
  return { home, storage, shown }
}

describe("filtering over several servers", () => {
  test("offers every server's sessions, labelled, and picks across them", () => {
    const { home, shown } = setup()
    expect(home.getSnapshot().sessionChoices.map((s) => [s.title, s.server])).toEqual([
      ["Garden Alder", "Alder"],
      ["Choir Alder", "Alder"],
      ["Garden Birch", "Birch"],
      ["Choir Birch", "Birch"],
    ])
    home.toggleSession(threadKey(A, "garden"))
    home.toggleSession(threadKey(B, "choir"))
    expect(shown()).toEqual(["beds", "hall"])
    expect(home.getSnapshot().counts.needs).toBe(2)
    expect(home.getSnapshot().elsewhere).toBe("2 more need you outside this filter")
  })

  test("is the union of servers and sessions, and a whole server includes its sessions", () => {
    const { home, shown } = setup()
    home.toggleSession(threadKey(A, "choir"))
    home.toggleSession(threadKey(B, "choir"))
    home.toggleServer(B)
    expect(shown()).toEqual(["songs", "seeds", "hall"])
    expect(home.getSnapshot().label).toBe("Birch, Choir Alder (Alder)")
    expect(home.getSnapshot().sessionChoices.map((s) => [s.checked, s.included])).toEqual([
      [false, null],
      [true, null],
      [true, "Birch"],
      [true, "Birch"],
    ])
    // Unticking the server brings back what was ticked under it.
    home.toggleServer(B)
    expect(shown()).toEqual(["songs", "hall"])
  })

  test("governs the queue until cleared, also after a restart", () => {
    const { home, storage } = setup()
    home.toggleSession(threadKey(A, "garden"))
    home.toggleSession(threadKey(B, "choir"))
    const again = createServersHome(storage)
    again.setSources(sources())
    const key = threadKey(A, "beds")
    const state = again.getSnapshot()
    expect(createQueue().around(key, queueEntries(state, key), [])).toEqual({
      previous: threadKey(B, "hall"),
      next: threadKey(B, "hall"),
    })
    expect(nextInQueue(state, key)?.id).toBe("hall")
    again.showAll()
    expect(nextInQueue(again.getSnapshot(), key)?.id).toBe("songs")
  })

  test("a thread outside the filter still leads into what the filter shows", () => {
    const { home } = setup()
    home.toggleSession(threadKey(B, "garden"))
    const key = threadKey(A, "songs")
    const state = home.getSnapshot()
    expect(createQueue().around(key, queueEntries(state, key), []).next).toBe(threadKey(B, "seeds"))
    expect(nextInQueue(state, key)?.id).toBe("seeds")
  })

  test("says when nothing is left", () => {
    const { home, shown } = setup()
    home.toggleSession(threadKey(A, "gone"))
    expect(shown()).toEqual([])
    expect(home.getSnapshot().nothingHere).toBe("Nothing needs you in 1 session no longer listed.")
    expect(nextInQueue(home.getSnapshot(), threadKey(A, "beds"))).toBeNull()
  })
})
