import { describe, expect, test } from "bun:test"
import type { HomeResponse, KnownSession } from "@threadwrangler/contract"
import { ApiError, createHome, createStart, type Ports } from "@threadwrangler/core"

// Starting a thread and reading an older hub, as a client without a DOM drives them.

const session = (id: string, status: KnownSession["status"] = "online") =>
  ({ id, title: id, project: "p", directory: "/thread/p", lastSeen: null, status }) as KnownSession

function client(saved: Record<string, string> = {}, refuse: string | null = null) {
  const stored = new Map(Object.entries(saved))
  const sent: unknown[] = []
  const transport = {
    getSessions: async () => ({
      sessions: [session("a"), session("b"), session("old", "gone")],
      lastUsed: "a",
    }),
    postRequest: async (input: unknown) => {
      if (refuse) throw new ApiError(refuse, 409)
      sent.push(input)
      return { holdMs: 5000 }
    },
    upload: async (name: string) => {
      if (name.startsWith("bad")) throw new Error("no room")
      return `up-${name}`
    },
  } as unknown as Ports["transport"]
  const storage = {
    get: (k: string) => stored.get(k) ?? null,
    set: (k: string, v: string) => void stored.set(k, v),
  }
  return { start: createStart({ storage, transport }), sent, storage, transport }
}

describe("starting a thread", () => {
  test("goes to the last session used, and keeps the draft for the next client", async () => {
    const { start, storage, transport } = client()
    await start.load()
    start.setText("compare hoses")
    expect(start.getSnapshot()).toMatchObject({ chosen: { id: "a" }, fromDefault: true })
    const again = createStart({ storage, transport })
    expect(again.getSnapshot().draft.text).toBe("compare hoses")
  })

  test("a chosen session that has ended is not replaced by another", async () => {
    const { start } = client()
    await start.load()
    start.pick("old")
    start.setText("x")
    expect(start.getSnapshot()).toMatchObject({ chosen: undefined, canStart: false })
    expect(start.submit()).toBe(false)
  })

  test("sends text and pictures, then clears the message and keeps the recipient", async () => {
    const { start, sent } = client()
    await start.load()
    start.pick("b")
    await start.attach("photo.jpg", "AA==")
    expect(start.submit()).toBe(true)
    // Home shows it as sent before the hub answers.
    expect(start.getSnapshot().outgoing).toMatchObject([{ to: "b", state: "held" }])
    await start.flush()
    expect(sent).toMatchObject([{ to: "b", text: "", images: ["up-photo.jpg"] }])
    expect(start.getSnapshot().draft).toEqual({ text: "", to: "b" })
  })

  test("waits for a picture that is still uploading", async () => {
    const { start } = client()
    await start.load()
    start.setText("x")
    const uploading = start.attach("photo.jpg", "AA==")
    expect(start.getSnapshot().canStart).toBe(false)
    await uploading
    expect(start.getSnapshot().canStart).toBe(true)
  })

  test("takes four pictures, counting those still uploading", async () => {
    const { start } = client()
    const all = [1, 2, 3, 4, 5].map((n) => start.attach(`${n}.jpg`, "AA=="))
    await Promise.all(all)
    expect(start.getSnapshot().images).toHaveLength(4)
  })

  test("a picture that failed to upload holds Start until it is removed", async () => {
    const { start } = client()
    await start.load()
    start.setText("x")
    await start.attach("bad.jpg", "AA==")
    expect(start.getSnapshot()).toMatchObject({ canStart: false, error: "no room" })
    await start.retry(start.getSnapshot().failed[0]?.id ?? 0)
    expect(start.getSnapshot().failed).toHaveLength(1)
    start.discard(start.getSnapshot().failed[0]?.id ?? 0)
    expect(start.getSnapshot().canStart).toBe(true)
  })

  test("a refusal keeps the draft and says why", async () => {
    const { start } = client({}, "the session is busy")
    await start.load()
    start.setText("x")
    start.submit()
    await start.flush()
    expect(start.getSnapshot()).toMatchObject({
      outgoing: [],
      error: "the session is busy",
      draft: { text: "x" },
    })
  })
})

describe("a hub older than the client", () => {
  const old = {
    home: [{ thread: { id: "w", state: "active" } }],
    sessions: [],
    requests: [],
  } as unknown as HomeResponse

  const read = async (data: unknown) => {
    const home = createHome(
      {
        storage: { get: () => null, set: () => {} },
        transport: { getHome: async () => data } as unknown as Ports["transport"],
        network: { openStream: () => stream(), onOnline: () => () => {} },
        focus: { isFocused: () => true, onFocus: () => () => {} },
      },
      { search: "", hash: "" },
    )
    const stop = home.start()
    await Bun.sleep(10)
    const snapshot = home.getSnapshot()
    stop()
    return snapshot
  }
  const stream = () => ({
    readyState: 0,
    onopen: null,
    onerror: null,
    addEventListener: () => {},
    close: () => {},
  })

  test("is reported as outdated, with nothing of it shown", async () => {
    expect(await read(old)).toMatchObject({ outdated: true, loading: false, all: [] })
  })

  test("is not outdated once it sends the away list", async () => {
    expect(await read({ ...old, home: [], away: [] })).toMatchObject({ outdated: false })
  })

  test("a failed read says offline and keeps what was read", async () => {
    let down = false
    const home = createHome(
      {
        storage: { get: () => null, set: () => {} },
        transport: {
          getHome: async () => {
            if (down) throw new Error("no route")
            return { ...old, home: [] }
          },
        } as unknown as Ports["transport"],
        network: { onOnline: () => () => {} },
        focus: { isFocused: () => true, onFocus: () => () => {} },
      },
      { search: "", hash: "" },
    )
    const stop = home.start()
    const settled = () => new Promise((done) => setTimeout(done, 10))
    expect(home.getSnapshot().loading).toBe(true)
    await settled()
    down = true
    home.refresh()
    await settled()
    expect(home.getSnapshot()).toMatchObject({ offline: true, loading: false })
    expect(home.getSnapshot().readAt).toBeGreaterThan(0)
    stop()
  })
})
