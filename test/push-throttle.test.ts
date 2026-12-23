import { afterEach, describe, expect, test } from "bun:test"
import type { PushMessage, PushProvider } from "../src/push/expo.ts"
import { Push } from "../src/push/push.ts"
import { SettingsStore } from "../src/settings/store.ts"
import { tempHub } from "./support.ts"

const ASK = `<Ask question="Go?"><Option id="yes">Yes</Option><Option id="no">No</Option></Ask>`
const cleanups: (() => void)[] = []
afterEach(() => {
  for (const done of cleanups.splice(0)) done()
})

function fixture() {
  const { hub, root, cleanup } = tempHub()
  cleanups.push(cleanup)
  const sent: PushMessage[] = []
  const provider: PushProvider = {
    send: async (message) => {
      sent.push(message)
      return { gone: false }
    },
    receipts: async () => ({ done: [], gone: [] }),
  }
  let clock = 1_000_000
  const store = new SettingsStore(
    root,
    {
      zone: "UTC",
      nudgeMinutes: 30,
      undoSeconds: 5,
      languages: [],
      model: "m",
    },
    () => clock,
  )
  const start = () =>
    new Push(
      root,
      hub,
      provider,
      () => clock,
      () => store.get(),
    )
  const later = (minutes: number) => {
    clock += minutes * 60_000
  }
  const ask = (title: string) => {
    const { id } = hub.create({ title, owner: "ses_owner" })
    hub.putBlock(id, "q", ASK)
  }
  const bodies = () => sent.map((m) => m.body)
  return { store, start, later, ask, sent, bodies }
}

describe("needs-you throttle", () => {
  test("is off until the user turns it on", async () => {
    const { start, ask, sent } = fixture()
    const push = start()
    push.tokens.add("ExponentPushToken[aaaaaaaaaaaa]")
    ask("One")
    await push.settled()
    expect(sent).toEqual([])
  })

  test("one per 30 minutes, the rest as a count, also across a restart", async () => {
    const { store, start, later, ask, bodies } = fixture()
    store.patch({ notify: { needs: true } })
    let push = start()
    push.tokens.add("ExponentPushToken[aaaaaaaaaaaa]")
    ask("One")
    ask("Two")
    ask("Three")
    await push.settled()
    expect(bodies()).toEqual(["A workstream needs you"])
    push.close()
    push = start()
    later(29)
    push.tick()
    await push.settled()
    expect(bodies()).toHaveLength(1)
    later(1)
    push.tick()
    await push.settled()
    expect(bodies()[1]).toBe("2 workstreams need you")
  })

  test("waits until the app has not been used for 5 minutes", async () => {
    const { store, start, later, ask, bodies } = fixture()
    store.patch({ notify: { needs: true } })
    const push = start()
    push.tokens.add("ExponentPushToken[aaaaaaaaaaaa]")
    push.active()
    ask("One")
    later(4)
    push.tick()
    await push.settled()
    expect(bodies()).toEqual([])
    later(1)
    push.tick()
    await push.settled()
    expect(bodies()).toEqual(["A workstream needs you"])
  })

  test("discarding quiet-time news does not discard what comes after quiet", async () => {
    const { store, start, later, ask, bodies } = fixture()
    const until = new Date(1_000_000 + 60_000).toISOString()
    store.patch({ notify: { needs: true }, after: "nothing" })
    store.patch({ pauseUntil: until })
    const push = start()
    push.tokens.add("ExponentPushToken[aaaaaaaaaaaa]")
    ask("During")
    later(2)
    ask("After")
    await push.settled()
    expect(bodies()).toEqual(["A workstream needs you"])
  })
})
