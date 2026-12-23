// Snooze and Archive, through the Hub the viewer and the agent share.
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHandler } from "../src/http/app.ts"
import { allowedHosts } from "../src/http/security.ts"
import { Hub } from "../src/hub/hub.ts"
import type { PushMessage } from "../src/push/expo.ts"
import { Push } from "../src/push/push.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen } from "./support.ts"

const ask = (q: string) =>
  `<Ask question="${q}"><Option id="a">A</Option><Option id="b">B</Option></Ask>`
const later = (ms: number) => new Date(Date.now() + ms).toISOString()
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

const NEEDS_ON = () => ({
  quietDays: [],
  windows: [],
  zone: "UTC",
  pauseUntil: null,
  skipUntil: null,
  after: "summary" as const,
  notify: { needs: true, finished: false },
})
const cleanups: (() => void)[] = []
afterEach(() => {
  for (const done of cleanups.splice(0)) done()
})

function fixture(tellMs = 20) {
  const root = mkdtempSync(join(tmpdir(), "status-hub-shelf-"))
  const woken: string[] = []
  const wake = async (_session: string, text: string) => {
    woken.push(text)
    return { delivered: true }
  }
  const hub = new Hub(new Store(root), wake, { tellMs })
  cleanups.push(() => {
    hub.shelf.close()
    rmSync(root, { recursive: true, force: true })
  })
  hub.create({ title: "Bed layout", id: "bed", owner: "ses_owner" })
  const pushed: PushMessage[] = []
  const push = new Push(
    root,
    hub,
    {
      async send(message) {
        pushed.push(message)
        return { gone: false }
      },
      async receipts() {
        return { done: [], gone: [] }
      },
    },
    Date.now,
    NEEDS_ON,
  )
  push.tokens.add("ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]")
  const home = async () => {
    const h = await hub.home()
    return { home: h.home.map((e) => e.workstream.id), away: h.away?.map((e) => e.workstream.id) }
  }
  return { hub, root, woken, pushed, push, home }
}

describe("attaching", () => {
  test("a picture the user attaches leaves the workstream archived", () => {
    const { hub } = fixture()
    hub.shelf.act("bed", "archive")
    hub.attachAsset(
      "bed",
      "a.svg",
      btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'),
    )
    expect(hub.view("bed").workstream.archived).toBeDefined()
  })
})

describe("deleting", () => {
  test("a snoozed workstream leaves no timer behind", async () => {
    const { hub, woken } = fixture()
    hub.shelf.act("bed", "snooze", later(30))
    hub.archiveWorkstream("bed", "done", true)
    hub.deleteWorkstream("bed", "bed")
    await wait(60)
    expect(woken).toEqual([])
  })
})

describe("snooze", () => {
  test("leaves Home, ignores updates and questions already open, and pushes nothing", async () => {
    const { hub, pushed, push, home, woken } = fixture()
    hub.putBlock("bed", "q", ask("Fence or shed?"))
    await push.settled()
    hub.shelf.act("bed", "snooze", later(60_000))
    hub.putBlock("bed", "note", "Still measuring.")
    hub.putBlock("bed", "q", ask("By the fence or the shed?"))
    hub.notify("bed", "half way")
    await push.settled()
    expect(await home()).toEqual({ home: [], away: ["bed"] })
    expect(hub.needsUser("bed")).toBe(false)
    expect(pushed).toHaveLength(1)
    expect(woken).toEqual([])
  })

  test("a new question ends it early, back to Needs you, with a push", async () => {
    const { hub, pushed, push, home } = fixture()
    hub.shelf.act("bed", "snooze", later(60_000))
    hub.putBlock("bed", "q", ask("Fence or shed?"))
    await push.settled()
    expect(await home()).toEqual({ home: ["bed"], away: [] })
    expect(hub.get("bed").back).toMatchObject({ from: "snooze", why: "question" })
    expect(pushed).toHaveLength(1)
  })

  test("comes back at its time without a push", async () => {
    const { hub, pushed, push, home } = fixture()
    hub.putBlock("bed", "q", ask("Fence or shed?"))
    await push.settled()
    hub.shelf.act("bed", "snooze", later(20))
    await wait(60)
    await push.settled()
    expect(await home()).toEqual({ home: ["bed"], away: [] })
    expect(hub.get("bed").back).toMatchObject({ why: "time" })
    expect(pushed).toHaveLength(1)
  })

  test("refuses a time that is not later than now", () => {
    const { hub } = fixture()
    expect(() => hub.shelf.act("bed", "snooze", later(-1000))).toThrow("later than now")
    expect(() => hub.shelf.act("bed", "snooze")).toThrow("later than now")
  })
})

describe("snooze until the agent replies", () => {
  const comment = { kind: "comment" as const, block: "note", text: "Which wood?" }

  async function waiting() {
    const f = fixture()
    f.hub.putBlock("bed", "note", "Cedar or pine.")
    submitSeen(f.hub, "bed", [comment])
    await f.hub.flushHeld()
    f.hub.shelf.act("bed", "snooze", "reply")
    return f
  }

  test("notes, block edits and working states do not end it", async () => {
    const { hub, pushed, push, home } = await waiting()
    hub.notify("bed", "half way")
    hub.putBlock("bed", "note", "Cedar, probably.")
    hub.setState("bed", "active")
    await push.settled()
    expect(await home()).toEqual({ home: [], away: ["bed"] })
    expect(hub.get("bed").snoozed?.until).toBeUndefined()
    expect(pushed).toHaveLength(0)
  })

  test.each([
    ["resolving the user's comment", (hub: Hub) => hub.resolveComments("bed", "note")],
    ["handing back as blocked", (hub: Hub) => hub.setState("bed", "blocked")],
    ["finishing", (hub: Hub) => hub.finish("bed")],
  ])("%s ends it, back on Home with a push", async (_name, reply) => {
    const { hub, pushed, push, home } = await waiting()
    reply(hub)
    await push.settled()
    expect(await home()).toEqual({ home: ["bed"], away: [] })
    expect(hub.get("bed").back).toMatchObject({ from: "snooze", why: "reply" })
    expect(pushed).toHaveLength(1)
  })

  test("a new question ends it", async () => {
    const { hub, pushed, push } = await waiting()
    hub.putBlock("bed", "q", ask("Fence or shed?"))
    await push.settled()
    expect(hub.get("bed").back).toMatchObject({ why: "question" })
    expect(pushed).toHaveLength(1)
  })

  test("with nothing sent or commented, finishing and resolving are not replies", async () => {
    const { hub, home } = fixture()
    hub.shelf.act("bed", "snooze", "reply")
    hub.resolveComments("bed")
    hub.finish("bed")
    expect(await home()).toEqual({ home: [], away: ["bed"] })
  })

  test("a reply leaves a timed snooze alone", async () => {
    const { hub, home } = await waiting()
    hub.shelf.act("bed", "snooze", later(60_000))
    hub.resolveComments("bed")
    expect(await home()).toEqual({ home: [], away: ["bed"] })
  })
})

describe("archive", () => {
  test("tells the agent only after the Undo window, and asks it not to write", async () => {
    const { hub, woken, home } = fixture()
    hub.putBlock("bed", "q", ask("Fence or shed?"))
    hub.shelf.act("bed", "archive")
    expect(woken).toEqual([])
    expect(await home()).toEqual({ home: [], away: ["bed"] })
    await wait(60)
    expect(woken).toHaveLength(1)
    expect(woken[0]).toContain("1 question was left unanswered")
    expect(woken[0]).toContain("Do not write")
  })

  test("Undo brings it back and tells the agent nothing", async () => {
    const { hub, woken, home } = fixture()
    hub.shelf.act("bed", "archive")
    hub.shelf.act("bed", "undo")
    await wait(60)
    expect(await home()).toEqual({ home: ["bed"], away: [] })
    expect(woken).toEqual([])
  })

  test.each([
    ["a block", (hub: Hub) => hub.putBlock("bed", "note", "Done.")],
    ["a note", (hub: Hub) => hub.notify("bed", "Done.")],
    ["a rename", (hub: Hub) => hub.rename("bed", { title: "Beds" })],
    ["a state", (hub: Hub) => hub.setState("bed", "active")],
  ])("%s from the agent brings it back, and Undo is then over", async (_name, write) => {
    const { hub, woken, home } = fixture()
    hub.shelf.act("bed", "archive")
    write(hub)
    await wait(60)
    expect(await home()).toEqual({ home: ["bed"], away: [] })
    expect(hub.get("bed").back).toMatchObject({ from: "archive", why: "agent" })
    expect(() => hub.shelf.act("bed", "undo")).toThrow("nothing left to undo")
    expect(woken).toEqual([])
  })

  test("a notice still owed when the hub stops is sent when it starts again", async () => {
    const { hub, root } = fixture()
    hub.shelf.act("bed", "archive")
    hub.shelf.close()
    const woken: string[] = []
    const next = new Hub(new Store(root), async (_s, text) => {
      woken.push(text)
      return { delivered: true }
    })
    await wait(30)
    await next.flushHeld()
    await wait(10)
    expect(woken).toHaveLength(1)
  })

  test("Undo of Restore puts it back in Archived", async () => {
    const { hub, home } = fixture()
    hub.archiveWorkstream("bed", "replaced by another")
    hub.shelf.act("bed", "restore")
    hub.shelf.act("bed", "undo")
    expect(await home()).toEqual({ home: [], away: ["bed"] })
    expect(hub.get("bed").archived?.reason).toBe("replaced by another")
  })
})

describe("the shelf route", () => {
  test("takes the viewer's action and refuses a foreign page and a form post", async () => {
    const { hub, root } = fixture()
    const server = createServer(
      createHandler({
        hub,
        viewerDir: root,
        allowed: allowedHosts("127.0.0.1"),
        publicUrl: "http://127.0.0.1",
      }),
    )
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    cleanups.push(() => server.close())
    const { port } = server.address() as { port: number }
    const post = (headers: Record<string, string>) =>
      fetch(`http://127.0.0.1:${port}/api/workstreams/bed/shelf`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "archive" }),
      }).then((r) => r.status)
    const json = { "content-type": "application/json" }
    expect(await post({ ...json, origin: "https://elsewhere.example" })).toBe(403)
    expect(await post({ "content-type": "text/plain" })).toBe(415)
    expect(hub.get("bed").archived).toBeUndefined()
    expect(await post(json)).toBe(204)
    expect(hub.get("bed").archived?.by).toBe("user")
  })
})
