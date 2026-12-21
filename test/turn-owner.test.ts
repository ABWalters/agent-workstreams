import { afterEach, describe, expect, test } from "bun:test"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

describe("the root session owns a workstream", () => {
  test("a subagent's workstream is owned by its root and remembers its creator", async () => {
    const roots = async (session: string) => (session === "sub" ? "root" : session)
    const f = tempHub({ delivered: true }, 60_000, roots)
    cleanup = f.cleanup

    const owners = await f.hub.ownerFor("sub")

    expect(owners).toEqual({ owner: "root", createdBy: "sub" })
  })

  test("a failed root lookup falls back to the caller", async () => {
    const roots = async () => {
      throw new Error("server down")
    }
    const f = tempHub({ delivered: true }, 60_000, roots)
    cleanup = f.cleanup

    expect(await f.hub.ownerFor("sub")).toEqual({ owner: "sub", createdBy: "sub" })
  })
})

describe("whose turn it is", () => {
  test("a sent batch hands the turn to the agent even while an Ask stays open", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "turn-a", owner: "root" })
    f.hub.putBlock("turn-a", "decision", ask)
    submitSeen(f.hub, "turn-a", [{ kind: "comment", block: "decision", text: "Why?" }])

    await f.hub.flushHeld()

    expect(f.hub.view("turn-a").turn.turn).toBe("agent")
    expect(f.hub.list()[0]?.needsYou).toBe(0)
  })

  test("a plain note keeps the turn with the agent", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "turn-b", owner: "root" })
    f.hub.putBlock("turn-b", "decision", "Pick a path.")
    submitSeen(f.hub, "turn-b", [{ kind: "comment", block: "decision", text: "Why?" }])
    await f.hub.flushHeld()

    f.hub.notify("turn-b", "Working on it.")
    f.hub.putBlock("turn-b", "progress", "Half done.")

    expect(f.hub.view("turn-b").turn.turn).toBe("agent")
  })

  test("a new Ask after a send hands the turn back to the user", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "turn-c", owner: "root" })
    f.hub.putBlock("turn-c", "decision", "Pick a path.")
    submitSeen(f.hub, "turn-c", [{ kind: "comment", block: "decision", text: "Why?" }])
    await f.hub.flushHeld()

    f.hub.putBlock("turn-c", "decision", ask)

    expect(f.hub.view("turn-c").turn.turn).toBe("you")
    expect(f.hub.list()[0]?.needsYou).toBe(1)
  })

  test("an undelivered wake keeps the turn with the user", async () => {
    const f = tempHub({ delivered: false, reason: "session gone" }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "turn-d", owner: "root" })
    f.hub.putBlock("turn-d", "decision", "Pick a path.")
    submitSeen(f.hub, "turn-d", [{ kind: "comment", block: "decision", text: "Why?" }])

    await f.hub.flushHeld()

    expect(f.hub.view("turn-d").turn.turn).toBe("you")
    expect(f.hub.view("turn-d").undelivered).toHaveLength(1)
  })
})
