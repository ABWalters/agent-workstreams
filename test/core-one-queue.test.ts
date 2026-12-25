import { expect, test } from "bun:test"
import { type HomeEntry, type HomeResponse, parsePageState } from "@threadwrangler/contract"
import {
  createQueue,
  createServersHome,
  nextInQueue,
  queueEntries,
  type ServerSource,
  threadKey,
} from "@threadwrangler/core"

const HOSTED = "https://official.example.com"
const LOCAL = "https://own.example.com"

const entry = (id: string, updatedAt: string, turn = "you"): HomeEntry =>
  ({
    thread: { id, title: id, state: "active", summary: "", owner: "ses_a", updatedAt },
    turn: { turn, since: null },
    needsYou: turn === "you" ? 1 : 0,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: null,
    nudge: null,
  }) as HomeEntry

function server(origin: string, home: HomeEntry[]) {
  let tell = () => {}
  const state = { read: reading(home), offline: false, readAt: 1 }
  const source: ServerSource = {
    origin,
    name: origin,
    signedIn: true,
    home: {
      getSnapshot: () => state,
      subscribe: (listener) => {
        tell = listener
        return () => {}
      },
      refresh: () => {},
      chooseSessions: () => {},
    },
  }
  return {
    source,
    // As a re-read after a reply or a lost connection would.
    now(next: HomeEntry[], offline = false) {
      Object.assign(state, { read: reading(next), offline })
      tell()
    },
  }
}

const reading = (home: HomeEntry[]): HomeResponse => ({
  home,
  away: [],
  sessions: [],
  requests: [],
})

function two() {
  const hosted = server(HOSTED, [entry("plan", "2026-12-25T12:00:00Z")])
  const local = server(LOCAL, [
    entry("plan", "2026-12-25T11:00:00Z"),
    entry("garden", "2026-12-25T10:00:00Z"),
  ])
  const home = createServersHome({ get: () => null, set: () => {} })
  home.setSources([hosted.source, local.source])
  return { hosted, local, home }
}

test("replying to a server's last pending thread moves on to another server's", () => {
  const { hosted, home } = two()
  const key = threadKey(HOSTED, "plan")
  const queue = createQueue()
  const at = () => queue.around(key, queueEntries(home.getSnapshot(), key), [])
  expect(at()).toEqual({
    previous: threadKey(LOCAL, "garden"),
    next: threadKey(LOCAL, "plan"),
  })
  hosted.now([entry("plan", "2026-12-25T12:30:00Z", "agent")])
  expect(at()).toEqual({
    previous: threadKey(LOCAL, "garden"),
    next: threadKey(LOCAL, "plan"),
  })
  expect(nextInQueue(home.getSnapshot(), key)).toMatchObject({ server: LOCAL, id: "plan" })
})

test("goes back across servers, and steps over one that cannot be reached", () => {
  const { hosted, home } = two()
  const key = threadKey(LOCAL, "garden")
  const around = createQueue().around(key, queueEntries(home.getSnapshot(), key), [])
  expect(around.previous).toBe(threadKey(LOCAL, "plan"))
  expect(nextInQueue(home.getSnapshot(), key)).toMatchObject({ server: HOSTED, id: "plan" })
  hosted.now([entry("plan", "2026-12-25T12:00:00Z")], true)
  expect(nextInQueue(home.getSnapshot(), key)).toMatchObject({ server: LOCAL, id: "plan" })
})

test("the server of the next thread reaches the composer", () => {
  const next = { id: "plan", server: LOCAL, title: "plan", needs: 1, question: null }
  const state = {
    hidden: false,
    finished: false,
    open: 0,
    clear: true,
    counts: {
      answers: 0,
      done: 0,
      left: 0,
      comments: 0,
      approvals: 0,
      rejections: 0,
      skips: 0,
      marked: 0,
    },
    uploading: false,
    held: null,
    undelivered: [],
    next,
  }
  expect(parsePageState(state)?.next).toEqual(next)
})
