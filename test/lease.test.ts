import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Hub } from "../src/hub/hub.ts"
import type { WakeResult, Waker } from "../src/hub/wake.ts"
import { Store } from "../src/store/store.ts"
import { submitSeen } from "./support.ts"

// A hub whose waker answers per session: `answers` maps a session to its wake result.
let cleanup: () => void = () => {}
afterEach(() => cleanup())

function leaseHub(leaseMs: number, answers: Record<string, WakeResult> = {}) {
  const root = mkdtempSync(join(tmpdir(), "threadwrangler-lease-"))
  const woken: { session: string; text: string }[] = []
  const wake: Waker = async (session, text) => {
    woken.push({ session, text })
    return answers[session] ?? { delivered: true }
  }
  const hub = new Hub(new Store(root), wake, {
    holdMs: 60_000,
    leaseMs,
    roots: async (session) => (session === "sub" ? "root" : session),
  })
  cleanup = () => rmSync(root, { recursive: true, force: true })
  hub.create({ title: "Lease", id: "lease", owner: "root", createdBy: "root" })
  hub.putBlock(
    "lease",
    "decide",
    '<Ask question="Which?"><Option id="a">A</Option><Option id="b">B</Option></Ask>',
  )
  return { hub, woken }
}

const comment = { kind: "comment" as const, block: "decide", text: "Why?" }

describe("a thread's lease routes its answers", () => {
  test("a fresh lease wakes the working subagent, with the reason in the prompt", async () => {
    const { hub, woken } = leaseHub(60_000)
    hub.renewLease("lease", "sub")
    submitSeen(hub, "lease", [comment])
    await hub.flushHeld()

    expect(woken.map((w) => w.session)).toEqual(["sub"])
    expect(woken[0]?.text).toContain("routed to the working subagent")
    expect(hub.view("lease").holder).toMatchObject({ session: "sub" })
  })

  test("an expired lease wakes the main chat, with the reason in the prompt", async () => {
    const { hub, woken } = leaseHub(0)
    hub.renewLease("lease", "sub")
    submitSeen(hub, "lease", [comment])
    await hub.flushHeld()

    expect(woken.map((w) => w.session)).toEqual(["root"])
    expect(woken[0]?.text).toContain("routed to the main chat: no active subagent")
  })

  test("a failed subagent wake falls back to the main chat", async () => {
    const { hub, woken } = leaseHub(60_000, {
      sub: { delivered: false, reason: "session gone" },
    })
    hub.renewLease("lease", "sub")
    const batch = submitSeen(hub, "lease", [comment])
    await hub.flushHeld()

    expect(woken.map((w) => w.session)).toEqual(["sub", "root"])
    expect(woken[1]?.text).toContain("the working subagent could not be woken")
    expect(hub.getBatch(batch.id)).toMatchObject({ state: "sent", wake: { delivered: true } })
  })

  test("when both wakes fail the batch is undelivered", async () => {
    const { hub } = leaseHub(60_000, {
      sub: { delivered: false, reason: "no sub" },
      root: { delivered: false, reason: "no root" },
    })
    hub.renewLease("lease", "sub")
    const batch = submitSeen(hub, "lease", [comment])
    await hub.flushHeld()

    expect(hub.getBatch(batch.id)).toMatchObject({
      state: "undelivered",
      wake: { delivered: false, reason: "no root" },
    })
    expect(hub.view("lease").undelivered).toEqual([batch.id])
  })
})
