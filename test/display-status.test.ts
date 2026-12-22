import { afterEach, describe, expect, test } from "bun:test"
import { displayStatus } from "@status-hub/contract"
import { submitSeen, tempHub } from "./support.ts"

let cleanup: () => void = () => {}
afterEach(() => cleanup())

const ask = `<Ask question="Which path?">
  <Option id="a">Do A</Option>
  <Option id="b">Do B</Option>
</Ask>`

// The one status a workstream shows: the stored state read against whose turn it is.
function shown(hub: ReturnType<typeof tempHub>["hub"], id: string) {
  const view = hub.view(id)
  return displayStatus(view.workstream.state, view.turn)
}

describe("the display status", () => {
  test("after a send the status is With agent, even though the stored state is waiting", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "disp-a", owner: "root" })
    f.hub.putBlock("disp-a", "decision", ask)
    f.hub.setState("disp-a", "waiting", "Pick a path")
    submitSeen(f.hub, "disp-a", [{ kind: "comment", block: "decision", text: "Why?" }])
    await f.hub.flushHeld()

    expect(f.hub.view("disp-a").workstream.state).toBe("waiting")
    expect(shown(f.hub, "disp-a").label).toBe("With agent")
    expect(f.hub.list()[0]?.needsYou).toBe(0)
  })

  test("a new Ask after the send flips it back to Waiting on you", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "disp-b", owner: "root" })
    f.hub.putBlock("disp-b", "decision", ask)
    f.hub.setState("disp-b", "waiting")
    submitSeen(f.hub, "disp-b", [{ kind: "comment", block: "decision", text: "Why?" }])
    await f.hub.flushHeld()

    f.hub.putBlock("disp-b", "second", ask.replace("Which path?", "Which owner?"))

    expect(shown(f.hub, "disp-b").label).toBe("Waiting on you")
  })

  test("blocked and finished win over whose turn it is", async () => {
    const f = tempHub({ delivered: true }, 0)
    cleanup = f.cleanup
    f.hub.create({ title: "t", id: "disp-c", owner: "root" })
    f.hub.putBlock("disp-c", "decision", ask)
    submitSeen(f.hub, "disp-c", [{ kind: "comment", block: "decision", text: "Why?" }])
    await f.hub.flushHeld()

    f.hub.setState("disp-c", "blocked", "Stuck")
    expect(shown(f.hub, "disp-c").kind).toBe("blocked")

    f.hub.finish("disp-c", "Done")
    expect(shown(f.hub, "disp-c").kind).toBe("finished")
    expect(f.hub.list()[0]?.needsYou).toBe(0)
  })
})
