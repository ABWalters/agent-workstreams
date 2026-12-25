// The thread page listens to the sends' tray. A send that has gone through stays in it, so it must
// not keep drawing the page again.
import { expect, test } from "bun:test"
import { createReply, createTray, type Ports, type Tray } from "@threadwrangler/core"
import { createElement, useMemo, useSyncExternalStore } from "react"
import { act, create } from "react-test-renderer"
import { useTrayTurns } from "../src/ui/useTrayTurns.ts"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const HOLD = 300
// In short steps: act holds back every draw until it ends.
async function wait(ms: number) {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    await act(() => new Promise<void>((done) => setTimeout(done, 20)))
  }
}

let draws = 0
let said: string | undefined
function ThreadPage({ tray }: { tray: Tray }) {
  const entries = useSyncExternalStore(tray.subscribe, tray.getSnapshot)
  useTrayTurns(useMemo(() => [entries], [entries]))
  draws++
  said = tray.pill("garden")?.action ?? undefined
  return null
}

test("after a send, the page is drawn again only when the snackbar changes", async () => {
  const kept = new Map<string, string>([["threadwrangler:hold-ms", String(HOLD)]])
  const storage: Ports["storage"] = {
    get: (k) => kept.get(k) ?? null,
    set: (k, v) => void kept.set(k, v),
  }
  const tray = createTray(storage)
  const transport = {
    postBatch: async (_: string, __: unknown, id: string) => ({
      batch: id,
      holdUntil: "",
      holdMs: HOLD,
    }),
    undoBatch: async () => {},
    retryBatch: async () => {},
    uploadAsset: async () => "",
  }
  const reply = createReply({ thread: "garden", storage, transport, tray })
  // The thread's page answers for its own drafts.
  reply.attachPage(
    (command) => {
      if (!("seq" in command)) return
      const payload = { seq: command.seq, drafts: {} }
      reply.receive({ v: 1, id: "page", type: "page.result", payload } as never)
    },
    () => {},
  )

  let view!: ReturnType<typeof create>
  act(() => {
    view = create(createElement(ThreadPage, { tray }))
  })

  reply.type("Looks good")
  await act(() => reply.send())
  await wait(50)
  expect(said).toBe("Undo")
  draws = 0
  await wait(1500)
  // The hub's answer is still in the tray; the snackbar has gone, with one draw.
  expect(tray.getSnapshot()).toHaveLength(1)
  expect(said).toBeUndefined()
  expect(draws).toBe(1)
  act(() => view.unmount())
})
