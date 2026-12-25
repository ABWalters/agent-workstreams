import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { sessionLabel } from "@threadwrangler/core"
import { Hub } from "../src/hub/hub.ts"
import type { Probe } from "../src/hub/sessions.ts"
import { Store } from "../src/store/store.ts"

const roots: string[] = []
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true })
})

// A hub whose OpenCode knows three sessions; "ses_old" has ended. Wakes are recorded.
function setup(opts: { delivered?: boolean; holdMs?: number; root?: string } = {}) {
  const root = opts.root ?? mkdtempSync(join(process.env.TMPDIR ?? "/tmp", "hub-req-"))
  if (!opts.root) roots.push(root)
  const woken: { session: string; text: string }[] = []
  const known: Record<string, Probe> = {
    ses_a: { title: "Offline map tiles", directory: "/work/trail-notes", status: "online" },
    ses_b: { title: "Pricing research", directory: "/work/notes-site", status: "online" },
    ses_old: { title: "Old icon cleanup", directory: "/work/sandbox", status: "gone" },
  }
  const parents: Record<string, string> = { ses_sub: "ses_a" }
  const hub = new Hub(
    new Store(root),
    async (session, text) => {
      woken.push({ session, text })
      return opts.delivered === false
        ? { delivered: false, reason: "offline" }
        : { delivered: true }
    },
    {
      holdMs: opts.holdMs ?? 30,
      roots: async (s) => parents[s] ?? s,
      probe: async (s) => known[s] ?? { title: "", directory: "", status: "gone" },
    },
  )
  // Meet the sessions the way the hub does: through their threads.
  hub.create({ title: "One", owner: "ses_a" })
  hub.create({ title: "Two", owner: "ses_b" })
  hub.create({ title: "Three", owner: "ses_old" })
  return { hub, woken, root }
}

const settle = () => new Promise((r) => setTimeout(r, 80))

describe("sessions the hub knows", () => {
  test("lists owners with title, project and status; a gone session stays; subagents fold into their root", async () => {
    const { hub } = setup()
    hub.renewLease("one", "ses_sub")
    const { sessions } = await hub.desk.sessions()
    expect(sessions.map((s) => s.id).sort()).toEqual(["ses_a", "ses_b", "ses_old"])
    const a = sessions.find((s) => s.id === "ses_a")
    expect(a).toMatchObject({
      title: "Offline map tiles",
      project: "trail-notes",
      status: "online",
    })
    expect(a?.lastSeen).not.toBeNull()
    expect(sessions.find((s) => s.id === "ses_old")?.status).toBe("gone")
  })
})

describe("a page's session", () => {
  test("names the owner, its root chat, an ended or unknown one, and none", async () => {
    const { hub } = setup()
    const text = (s: Parameters<typeof sessionLabel>[0]) =>
      Object.values(sessionLabel(s)).filter(Boolean).join(" · ")
    const line = async (id: string) => text((await hub.pageView(id)).session)
    expect(await line("one")).toBe("Offline map tiles · trail-notes")
    expect(await line("three")).toBe("Old icon cleanup · sandbox · ended")
    hub.create({ title: "Sub", owner: "ses_sub" })
    expect(await line("sub")).toBe("Offline map tiles · trail-notes")
    hub.create({ title: "Lost", owner: "ses_123456789" })
    expect(await line("lost")).toBe("session 456789 · ended")
    hub.create({ title: "Loose", owner: null })
    expect(await line("loose")).toBe("No session")
    expect(text({ id: "x", title: "T", project: "", status: "unknown" })).toBe("T · status unknown")
  })
})

describe("start a thread from Home", () => {
  test("a request waits out the hold, wakes the session once, and becomes the thread", async () => {
    const { hub, woken } = setup()
    const sent = await hub.desk.submit({
      to: "ses_a",
      text: "Add an elevation chart",
      subject: "Chart",
    })
    expect(woken).toHaveLength(0)
    expect((await hub.home()).requests[0]).toMatchObject({
      id: sent.id,
      state: "held",
      toTitle: "Offline map tiles",
    })

    await settle()
    expect(woken).toHaveLength(1)
    expect(woken[0]?.session).toBe("ses_a")
    expect(woken[0]?.text).toContain("Please start a thread based on this message:")
    expect(woken[0]?.text).toContain("Add an elevation chart")
    expect(woken[0]?.text).toContain(`request: "${sent.id}"`)
    expect((await hub.home()).requests[0]?.state).toBe("waiting")

    const made = hub.create({ title: "Elevation chart", owner: "ses_a", request: sent.id })
    expect(made.request).toBe(sent.id)
    const home = await hub.home()
    expect(home.requests).toEqual([])
    expect(home.home.find((e) => e.thread.id === made.id)?.thread.request).toBe(sent.id)
  })

  test("undo inside the hold sends nothing; after the hold it is refused", async () => {
    const { hub, woken } = setup({ holdMs: 200 })
    const sent = await hub.desk.submit({ to: "ses_b", text: "Hello" })
    hub.desk.undo(sent.id)
    await new Promise((r) => setTimeout(r, 260))
    expect(woken).toHaveLength(0)
    expect((await hub.home()).requests).toEqual([])

    const later = await hub.desk.submit({ to: "ses_b", text: "Again" })
    await new Promise((r) => setTimeout(r, 260))
    expect(() => hub.desk.undo(later.id)).toThrow(/already sent/)
  })

  test("a session that is gone, or unknown, cannot be chosen", async () => {
    const { hub, woken } = setup()
    await expect(hub.desk.submit({ to: "ses_old", text: "x" })).rejects.toThrow(/has ended/)
    await expect(hub.desk.submit({ to: "ses_nope", text: "x" })).rejects.toThrow(/does not know/)
    await expect(hub.desk.submit({ to: "ses_a", text: "  " })).rejects.toThrow(/message/)
    await settle()
    expect(woken).toHaveLength(0)
  })

  test("not delivered: retry, and send to another session", async () => {
    const { hub, woken } = setup({ delivered: false })
    const sent = await hub.desk.submit({ to: "ses_a", text: "Try me" })
    await settle()
    const [view] = (await hub.home()).requests
    expect(view).toMatchObject({ state: "undelivered", reason: "offline" })

    await hub.desk.retry(sent.id, "ses_b")
    await settle()
    expect(woken.map((w) => w.session)).toEqual(["ses_a", "ses_b"])
    expect((await hub.home()).requests[0]?.to).toBe("ses_b")
    await expect(hub.desk.retry(sent.id, "ses_old")).rejects.toThrow(/has ended/)
  })

  test("retry resolves only once delivery was tried", async () => {
    const opts = { delivered: false }
    const { hub } = setup(opts)
    const sent = await hub.desk.submit({ to: "ses_a", text: "Try me" })
    await settle()

    opts.delivered = true
    await hub.desk.retry(sent.id)
    expect((await hub.home()).requests[0]?.state).not.toBe("undelivered")
  })

  test("create_thread refuses an unknown, used or withdrawn request id", async () => {
    const { hub } = setup()
    expect(() => hub.create({ title: "X", owner: "ses_a", request: "req_nope" })).toThrow(
      /no request/,
    )
    const sent = await hub.desk.submit({ to: "ses_a", text: "Go" })
    await settle()
    hub.create({ title: "First", owner: "ses_a", request: sent.id })
    expect(() => hub.create({ title: "Second", owner: "ses_a", request: sent.id })).toThrow(
      /already started/,
    )
    const undone = await hub.desk.submit({ to: "ses_a", text: "Nope" })
    hub.desk.undo(undone.id)
    expect(() => hub.create({ title: "Third", owner: "ses_a", request: undone.id })).toThrow(
      /withdrawn/,
    )
  })

  test("the last recipient is the To default, unless it has ended; requests survive a restart", async () => {
    const first = setup()
    expect((await first.hub.desk.sessions()).lastUsed).toBeNull()
    await first.hub.desk.submit({ to: "ses_b", text: "One" })
    expect((await first.hub.desk.sessions()).lastUsed).toBe("ses_b")

    // A new process over the same root sends the held request at start.
    const second = setup({ root: first.root, holdMs: 5000 })
    await second.hub.flushHeld()
    expect(second.woken.map((w) => w.session)).toEqual(["ses_b"])
    expect((await second.hub.home()).requests[0]?.state).toBe("waiting")
  })
})
