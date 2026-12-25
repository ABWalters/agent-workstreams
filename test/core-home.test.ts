import { afterEach, describe, expect, test } from "bun:test"
import { type HomeEntry, type HomeResponse, UNTIL_REPLY } from "@threadwrangler/contract"
import {
  createHome,
  createHttpTransport,
  createNotices,
  createShelfActions,
  deriveHome,
  type Ports,
  parseRoute,
} from "@threadwrangler/core"

// Home as any client drives it: a fake hub behind the real transport, and fake ports. No DOM.

const entry = (id: string, over: Partial<HomeEntry> = {}, owner = "ses_a"): HomeEntry =>
  ({
    thread: { id, title: id, state: "active", summary: "", owner },
    turn: { turn: "agent", since: null },
    needsYou: 0,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: null,
    nudge: null,
    ...over,
  }) as HomeEntry

const asking = (id: string, owner?: string) =>
  entry(id, { turn: { turn: "you", since: null }, needsYou: 1 }, owner)

function client(home: HomeEntry[], saved: Record<string, string> = {}) {
  const hub = {
    response: {
      home,
      sessions: [{ id: "ses_a", title: "Garden" }],
      requests: [],
      away: [],
    } as unknown as HomeResponse,
    calls: [] as string[],
    refuse: null as string | null,
  }
  let change: ((event: { data: string }) => void) | undefined
  const listeners: Record<"focus" | "online", (() => void)[]> = { focus: [], online: [] }
  const listen = (kind: "focus" | "online") => (run: () => void) => {
    listeners[kind].push(run)
    return () => {
      listeners[kind] = listeners[kind].filter((l) => l !== run)
    }
  }
  const stored = new Map(Object.entries(saved))
  const ports: Ports = {
    storage: { get: (k) => stored.get(k) ?? null, set: (k, v) => void stored.set(k, v) },
    transport: createHttpTransport(async (url, init) => {
      hub.calls.push(`${init?.method ?? "GET"} ${url}`)
      if (init?.method && hub.refuse) {
        return { ok: false, status: 409, json: async () => ({ error: hub.refuse }) }
      }
      const body = structuredClone(hub.response)
      return { ok: true, status: init?.method ? 204 : 200, json: async () => body }
    }),
    network: {
      openStream: () => ({
        readyState: 1,
        onopen: null,
        onerror: null,
        addEventListener: (_, listener) => {
          change = listener
        },
        close: () => {},
      }),
      onOnline: listen("online"),
    },
    focus: { isFocused: () => true, onFocus: listen("focus") },
  }
  return {
    hub,
    ports,
    stored,
    listeners,
    write: (homeChanged: boolean) =>
      change?.({ data: JSON.stringify({ thread: "x", home: homeChanged }) }),
    reads: () => hub.calls.filter((c) => c === "GET /api/home").length,
  }
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
}
let stop = () => {}
afterEach(() => stop())

async function open(c: ReturnType<typeof client>, hash = "") {
  const home = createHome(c.ports, { search: "", hash })
  stop = home.start()
  await settle()
  return home
}

describe("Home in the core", () => {
  test("groups by whose turn it is, and keeps the snapshot until something changes", async () => {
    const done = entry("done")
    done.thread.state = "finished"
    const home = await open(client([asking("seeds"), entry("frost"), done]))
    const state = home.getSnapshot()
    expect(state.counts).toEqual({ needs: 1, moving: 1 })
    expect(state.brief).toBe("1 thing needs you.")
    expect(state.shown.map((e) => e.thread.id)).toEqual(["seeds"])
    expect(state.finished.map((e) => e.thread.id)).toEqual(["done"])
    expect(home.getSnapshot()).toBe(state)
    home.choose("moving")
    expect(home.getSnapshot().shown.map((e) => e.thread.id)).toEqual(["frost"])
    expect(home.getSnapshot().finished).toEqual([])
  })

  test("finished threads sit under You, and never count as needing the user", () => {
    const done = entry("done", { needsYou: 1, turn: { turn: "you", since: null } })
    done.thread.state = "finished"
    const state = deriveHome(
      { home: [done, asking("seeds")], sessions: [], requests: [], away: [] } as HomeResponse,
      [],
      { tab: "needs", awayView: null },
    )
    expect(state.counts.needs).toBe(1)
    expect(state.brief).toBe("1 thing needs you.")
    expect(state.shown.map((e) => e.thread.id)).toEqual(["seeds"])
    expect(state.finished.map((e) => e.thread.id)).toEqual(["done"])
    expect(state.empty).toBe(false)
  })

  test("the Snoozed and Archived lists show no finished threads", () => {
    const done = entry("done")
    done.thread.state = "finished"
    const state = deriveHome(
      { home: [done], sessions: [], requests: [], away: [] } as HomeResponse,
      [],
      { tab: "needs", awayView: "archived" },
    )
    expect(state.finished).toEqual([])
  })

  test("the session filter narrows every group and is remembered", async () => {
    const c = client([asking("seeds"), asking("loans", "ses_b")])
    const home = await open(c)
    home.chooseSessions(["ses_a"])
    expect(home.getSnapshot().counts.needs).toBe(1)
    expect(home.getSnapshot().elsewhere).toBe("1 more needs you in other sessions")
    expect(c.stored.get("threadwrangler:home-sessions")).toBe('["ses_a"]')
    const again = createHome(c.ports, { search: "", hash: "" })
    expect(again.getSnapshot().picked).toEqual(["ses_a"])
  })

  test("re-reads on a write that changes Home, on focus and online, keeping rows", async () => {
    const c = client([asking("seeds"), entry("frost")])
    const home = await open(c)
    const [first] = home.getSnapshot().shown
    c.write(false)
    await settle()
    expect(c.reads()).toBe(1)
    c.hub.response.home[1] = asking("frost")
    c.write(true)
    await settle()
    expect(home.getSnapshot().counts.needs).toBe(2)
    expect(home.getSnapshot().shown[0]).toBe(first as HomeEntry)
    c.listeners.focus[0]?.()
    await settle()
    c.listeners.online[0]?.()
    await settle()
    expect(c.reads()).toBe(4)
    stop()
    expect(c.listeners.focus).toHaveLength(0)
  })

  test("the hash names the tab and the away list", () => {
    expect(parseRoute("#moving")).toEqual({ tab: "moving", awayView: null })
    expect(parseRoute("#snoozed")).toEqual({ tab: "needs", awayView: "snoozed" })
  })

  test("a hash from the removed Idle tab opens You", () => {
    expect(parseRoute("#idle")).toEqual({ tab: "needs", awayView: null })
  })

  test("archiving offers an Undo, and a refusal is said instead", async () => {
    const c = client([])
    const notices = createNotices()
    const { shelve } = createShelfActions(c.ports.transport, notices)
    let reread = 0
    expect(await shelve("seeds", "archive", undefined, () => reread++)).toBe(true)
    notices.getSnapshot()[0]?.action?.run()
    await settle()
    expect(c.hub.calls).toEqual(["POST /api/threads/seeds/shelf", "POST /api/threads/seeds/shelf"])
    expect(reread).toBe(2)

    notices.clear()
    c.hub.refuse = "already archived"
    expect(await shelve("seeds", "archive", undefined, () => reread++)).toBe(false)
    expect(notices.getSnapshot().map((n) => n.text)).toEqual(["already archived"])
  })

  test("snoozing until the agent replies is listed after the timed ones, with an Undo", async () => {
    const away = (id: string, until?: string) =>
      entry(id, {
        thread: { ...entry(id).thread, snoozed: { at: "", until, open: [] } },
      })
    const c = client([])
    c.hub.response.away = [away("reply"), away("later", "2026-12-25T09:00:00.000Z")]
    c.hub.response.away.push(away("soon", "2026-12-24T09:00:00.000Z"))
    const home = await open(c)
    const ids = home.getSnapshot().snoozed.map((e) => e.thread.id)
    expect(ids).toEqual(["soon", "later", "reply"])

    const notices = createNotices()
    const { shelve } = createShelfActions(c.ports.transport, notices)
    expect(await shelve("seeds", "snooze", UNTIL_REPLY, () => {})).toBe(true)
    expect(notices.getSnapshot()[0]).toMatchObject({
      text: "Snoozed until the agent replies",
      undo: true,
    })
  })
})

test("Home reads again when a reply is about to count as unread", async () => {
  const sent = { phase: "waiting" as const, items: 1, since: new Date().toISOString() }
  const { ports, reads } = client([entry("late", { sent: { ...sent, unreadIn: 20 } })])
  const home = createHome(ports, { search: "", hash: "" })
  stop = home.start()
  await settle()
  const before = reads()
  await new Promise((done) => setTimeout(done, 1100))
  expect(reads()).toBeGreaterThan(before)
})
