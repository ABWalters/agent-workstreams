import { describe, expect, test } from "bun:test"
import type { HomeEntry, HomeResponse, SettingsPatch } from "@threadwrangler/contract"
import {
  addServer,
  createQueue,
  createServersHome,
  createSharedQuiet,
  parseRoute,
  parseServers,
  type QuietServer,
  type SavedServer,
  type ServerSource,
  threadKey,
} from "@threadwrangler/core"

const OFFICIAL = "https://official.example.com"
const A = "https://a.example.com"
const B = "https://b.example.com"

const entry = (id: string, updatedAt: string, owner = "ses_a"): HomeEntry =>
  ({
    thread: { id, title: id, state: "active", summary: "", owner, updatedAt },
    turn: { turn: "you", since: null },
    needsYou: 1,
    latestNote: null,
    question: null,
    changes: { opened: true, fresh: 0, updated: 0 },
    sent: null,
    stale: null,
    nudge: null,
  }) as HomeEntry

const reading = (home: HomeEntry[]): HomeResponse => ({
  home,
  away: [],
  sessions: [{ id: "ses_a", title: "Garden", directory: "", threadCount: 1, needsYouCount: 1 }],
  requests: [],
})

function source(origin: string, home: HomeEntry[], over: Partial<ServerSource> = {}) {
  const state = { read: reading(home), offline: false, readAt: 1 }
  const chosen: string[][] = []
  return {
    chosen,
    state,
    origin,
    name: origin,
    signedIn: true,
    home: {
      getSnapshot: () => state,
      subscribe: () => () => {},
      refresh: () => {},
      chooseSessions: (ids: string[]) => void chosen.push(ids),
    },
    ...over,
  }
}

const store = () => {
  const map = new Map<string, string>()
  return {
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => void map.set(k, v),
  }
}

const keys = (list: { server: string; thread: { id: string } }[]) =>
  list.map((e) => threadKey(e.server, e.thread.id))

describe("the saved list", () => {
  test("the list from before names still loads", () => {
    const old = JSON.stringify([
      { origin: OFFICIAL, hosted: true },
      { origin: A, hosted: false },
      { nonsense: 1 },
    ])
    expect(parseServers(old).map((s) => [s.name, s.push])).toEqual([
      ["", true],
      ["", true],
    ])
  })

  test("an address an older version saved as the name is no name", () => {
    const old = JSON.stringify([
      { origin: OFFICIAL, hosted: true, name: "Official server" },
      { origin: A, hosted: false, name: "a.example.com" },
      { origin: B, hosted: false, name: "Studio" },
    ])
    expect(parseServers(old).map((s) => s.name)).toEqual(["", "", "Studio"])
  })

  test("a server added again without a name keeps the one it had", () => {
    const named: SavedServer = { origin: A, hosted: false, name: "Studio", push: true }
    expect(addServer([named], { ...named, name: "" })[0]?.name).toBe("Studio")
  })

  test("adding keeps the others; the same server at another address is not doubled", () => {
    const one: SavedServer = { origin: A, hosted: false, name: "A", id: "s1", push: true }
    const two: SavedServer = { origin: B, hosted: false, name: "B", push: true }
    const list = addServer(addServer([], one), two)
    expect(list.map((s) => s.name)).toEqual(["A", "B"])
    const moved = addServer(list, { ...one, origin: "https://a2.example.com" })
    expect(moved.map((s) => s.origin)).toEqual(["https://a2.example.com", B])
  })
})

describe("one Home over several servers", () => {
  const a = () => source(A, [entry("notes", "2026-01-03"), entry("maps", "2026-01-01")])
  const b = () => source(B, [entry("notes", "2026-01-02")])

  test("is one list, newest first, telling the same id apart", () => {
    const home = createServersHome(store())
    home.setSources([a(), b()])
    const s = home.getSnapshot()
    expect(keys(s.shown)).toEqual([`${A} notes`, `${B} notes`, `${A} maps`])
    expect(s.counts.needs).toBe(3)
    expect(s.named).toBe(true)
  })

  test("names no server while only one shows, and remembers the choice", () => {
    const storage = store()
    const home = createServersHome(storage)
    const [one, two] = [a(), b()]
    home.setSources([one, two])
    home.chooseServer(B)
    expect(keys(home.getSnapshot().shown)).toEqual([`${B} notes`])
    expect(home.getSnapshot().named).toBe(false)
    home.chooseSessions(["ses_a"])
    expect(two.chosen.at(-1)).toEqual(["ses_a"])
    expect(one.chosen.at(-1)).toEqual([])
    const again = createServersHome(storage)
    again.setSources([a(), b()])
    expect(again.getSnapshot().server).toBe(B)
  })

  test("hides a signed-out server and keeps an offline one's last reading", () => {
    const home = createServersHome(store())
    const off = a()
    off.state.offline = true
    home.setSources([off, { ...b(), signedIn: false }])
    const s = home.getSnapshot()
    expect(keys(s.shown)).toEqual([`${A} notes`, `${A} maps`])
    expect(s.down.map((x) => x.origin)).toEqual([A])
    expect(s.signedOut.map((x) => x.origin)).toEqual([B])
    expect(s.named).toBe(false)
  })

  test("previous and next cross servers by server and id", () => {
    const home = createServersHome(store())
    home.setSources([a(), b()])
    home.navigate("#needs")
    const around = createQueue().around(`${B} notes`, home.getSnapshot().all, [])
    expect(around).toEqual({
      previous: `${A} notes`,
      next: `${A} maps`,
    })
    expect(parseRoute("#needs").tab).toBe("needs")
  })
})

describe("one quiet-hours setting", () => {
  const server = (origin: string, days: number[]) => {
    const s = {
      origin,
      up: true,
      settings: { quietDays: days, windows: [], pauseUntil: null, after: "summary" },
      data: () => ({ settings: s.settings }) as never,
      put: async (patch: SettingsPatch) => {
        if (s.up) Object.assign(s.settings, patch)
        return s.up
      },
    }
    return s satisfies QuietServer
  }

  test("writes every server, and the offline one when it is back", async () => {
    const storage = store()
    const [a, b] = [server(A, []), server(B, [])]
    b.up = false
    await createSharedQuiet(storage).save([a, b], { quietDays: [5] })
    expect([a.settings.quietDays, b.settings.quietDays]).toEqual([[5], []])
    b.up = true
    // Also after a restart.
    const later = createSharedQuiet(storage)
    expect(later.waiting(B)).toBe(true)
    expect(later.differing([a, b])).toEqual([])
    await later.flush(b)
    expect(b.settings.quietDays).toEqual([5])
    expect(later.waiting(B)).toBe(false)
  })

  test("says where they differ and takes one over", async () => {
    const [a, b] = [server(A, [5]), server(B, [6])]
    const quiet = createSharedQuiet(store())
    expect(quiet.differing([a, b])).toEqual([A, B])
    await quiet.adopt([a, b], B)
    expect(a.settings.quietDays).toEqual([6])
    expect(quiet.differing([a, b])).toEqual([])
  })

  test("sends a pause that ran out while the server was away as no pause", async () => {
    const [a] = [server(A, [])]
    let now = Date.parse("2026-12-25T10:00:00Z")
    const quiet = createSharedQuiet(store(), () => now)
    a.up = false
    await quiet.save([a], { pauseUntil: "2026-12-25T11:00:00Z", quietDays: [5] })
    now = Date.parse("2026-12-25T12:00:00Z")
    a.up = true
    await quiet.flush(a)
    expect(a.settings).toMatchObject({ pauseUntil: null, quietDays: [5] })
  })

  test("sees a different fixed time zone and takes it over", async () => {
    // As a real server does: a zone is taken while following devices, and fixing it keeps it.
    const zoned = (origin: string, zone: string) => {
      const s = server(origin, [])
      const settings = Object.assign(s.settings, { zone, zoneMode: "fixed" })
      s.put = async ({ deviceZone, ...patch }: SettingsPatch) => {
        Object.assign(settings, patch)
        if (deviceZone && settings.zoneMode === "auto") settings.zone = deviceZone
        return true
      }
      return Object.assign(s, { zone: () => `${settings.zoneMode} ${settings.zone}` })
    }
    const [a, b] = [zoned(A, "Europe/Berlin"), zoned(B, "Asia/Tokyo")]
    const quiet = createSharedQuiet(store())
    expect(quiet.differing([a, b])).toEqual([A, B])
    await quiet.adopt([a, b], B)
    expect(a.zone()).toBe("fixed Asia/Tokyo")
    expect(quiet.differing([a, b])).toEqual([])
  })
})
