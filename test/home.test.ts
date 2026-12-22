import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import type { SessionInfoOf } from "../src/hub/owner.ts"
import { Store } from "../src/store/store.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = '<Ask question="Which?"><Option id="a">A</Option><Option id="b">B</Option></Ask>'

function homeHub(sessionInfo: SessionInfoOf) {
  const root = mkdtempSync(join(tmpdir(), "status-hub-home-"))
  cleanup = () => rmSync(root, { recursive: true, force: true })
  return new Hub(new Store(root), async () => ({ delivered: true }), {
    holdMs: 60_000,
    sessionInfo,
  })
}

describe("Home sessions", () => {
  test("workstreams roll up under their owning main chat, with titles and counts", async () => {
    const hub = homeHub(async (session) =>
      session === "ses_alpha"
        ? { title: "Alpha chat", directory: "/home/user/dev/alpha" }
        : { title: "Beta chat", directory: "/home/user/dev/beta" },
    )
    hub.create({ title: "One", id: "one", owner: "ses_alpha" })
    hub.putBlock("one", "decide", ask) // needs you
    hub.create({ title: "Two", id: "two", owner: "ses_alpha" })
    hub.create({ title: "Three", id: "three", owner: "ses_beta" })
    hub.setState("three", "blocked")

    const { sessions } = await hub.home()

    expect(sessions).toEqual([
      {
        id: "ses_alpha",
        title: "Alpha chat",
        directory: "/home/user/dev/alpha",
        workstreamCount: 2,
        needsYouCount: 1,
      },
      {
        id: "ses_beta",
        title: "Beta chat",
        directory: "/home/user/dev/beta",
        workstreamCount: 1,
        // Waiting hands the turn to the user, which is what the Needs you tab counts.
        needsYouCount: 1,
      },
    ])
  })

  test("an unreachable OpenCode falls back to a short id and keeps the counts", async () => {
    const hub = homeHub(async () => {
      throw new Error("server down")
    })
    hub.create({ title: "Solo", id: "solo", owner: "ses_redacted" })

    const { sessions } = await hub.home()

    expect(sessions).toEqual([
      {
        id: "ses_redacted",
        title: "ses_redacted",
        directory: "",
        workstreamCount: 1,
        needsYouCount: 0,
      },
    ])
  })

  test("each workstream carries the first question it still owes, or none", async () => {
    const hub = homeHub(async () => undefined)
    hub.create({ title: "Asking", id: "asking", owner: null })
    hub.putBlock("asking", "decide", ask)
    hub.create({ title: "Quiet", id: "quiet", owner: null })

    const { home } = await hub.home()
    const byId = Object.fromEntries(home.map((e) => [e.workstream.id, e.question]))

    expect(byId).toEqual({ asking: "Which?", quiet: null })
  })

  test("a workstream with no owner is listed under no session", async () => {
    const hub = homeHub(async () => undefined)
    hub.create({ title: "Orphan", id: "orphan", owner: null })

    const payload = await hub.home()

    expect(payload.sessions).toEqual([])
    expect(payload.home.map((e) => e.workstream.id)).toEqual(["orphan"])
  })
})
