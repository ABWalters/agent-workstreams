// A reply to a finished thread reopens it, so the work can go on.
import { afterEach, describe, expect, test } from "bun:test"
import { submitSeen, tempHub } from "./support.ts"

let done = () => {}
afterEach(() => done())

function finished(owner: string | null = "ses_owner") {
  const temp = tempHub({ delivered: true }, 60_000)
  done = temp.cleanup
  const { hub } = temp
  hub.create({ id: "t", title: "T", owner })
  hub.putBlock("t", "intro", "Words")
  hub.finish("t", "Shipped")
  return temp
}

const reply = (text: string) => [{ kind: "reply" as const, text }]
const state = (hub: ReturnType<typeof finished>["hub"]) => ({
  state: hub.view("t").thread.state,
  turn: hub.view("t").turn.turn,
  blocks: hub.view("t").blocks.map((b) => b.id),
})

describe("replying to a finished thread", () => {
  test("it is active again, with the agent", () => {
    const { hub } = finished()
    submitSeen(hub, "t", reply("go on"))
    expect(state(hub)).toEqual({ state: "active", turn: "agent", blocks: ["intro"] })
  })

  test("the finish summary leaves no Removed line", () => {
    const { hub } = finished()
    hub.markRead("t", { action: "open" })
    submitSeen(hub, "t", reply("go on"))
    expect(hub.view("t").changes.entries).toEqual([])
  })

  test("the owning session is woken and told it was reopened", async () => {
    const { hub, woken } = finished()
    submitSeen(hub, "t", reply("go on"))
    await hub.flushHeld()
    expect(woken.map((w) => w.session)).toEqual(["ses_owner"])
    expect(woken[0]?.text).toContain("this reply reopened it")
    expect(hub.responses({ thread: "t" }).responses[0]?.reopened).toBe(true)
  })

  test("with no session to reach, the reply is kept and the page says it was not delivered", async () => {
    const { hub } = finished(null)
    submitSeen(hub, "t", reply("go on"))
    await hub.flushHeld()
    expect(state(hub)).toMatchObject({ state: "active", turn: "you" })
    expect(hub.view("t").undelivered).toHaveLength(1)
  })

  test("Undo finishes it again", () => {
    const { hub } = finished()
    const first = submitSeen(hub, "t", reply("go on"))
    const second = submitSeen(hub, "t", reply("and this"))
    hub.undoBatch(second.id)
    expect(state(hub).state).toBe("active")
    hub.undoBatch(first.id)
    expect(state(hub)).toMatchObject({ state: "finished", blocks: ["intro", "finished"] })
  })

  test("Undo leaves it open when the agent has written a block since the reply", () => {
    const { hub } = finished()
    const batch = submitSeen(hub, "t", reply("go on"))
    hub.putBlock("t", "more", "More words")
    hub.undoBatch(batch.id)
    expect(state(hub).state).toBe("active")
  })

  test("Undo leaves it open when the agent has set a state since", () => {
    const { hub } = finished()
    const batch = submitSeen(hub, "t", reply("go on"))
    hub.setState("t", "active")
    hub.undoBatch(batch.id)
    expect(state(hub).state).toBe("active")
  })
})
