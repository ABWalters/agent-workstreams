// The hosted hub marks a reply no agent has read, the same as the local one.
import { runInDurableObject } from "cloudflare:test"
import type { ThreadView } from "@threadwrangler/contract"
import type { Hub } from "@threadwrangler/rules"
import { expect, test } from "vitest"
import { hubFor, signIn } from "./support.ts"

const inHub = async <T>(work: (hub: Hub) => T | Promise<T>) =>
  runInDurableObject(await hubFor(), (instance) => work((instance as unknown as { hub: Hub }).hub))

test("a reply delivered and not read for 5 minutes is shown as such", async () => {
  await inHub(async (hub) => {
    hub.create({ id: "unread", title: "Unread", owner: null })
    await hub.listen("sub_unread", "unread", "ses_a")
    hub.submitBatch("unread", [{ kind: "reply", text: "go" }])
  })
  await new Promise((done) => setTimeout(done, 300))
  await inHub((hub) => hub.runDue())
  // As if it had been delivered long ago.
  await runInDurableObject(await hubFor(), (instance) => {
    const { store } = instance as unknown as {
      store: {
        readBatches(id: string): { sentAt?: string }[]
        writeBatch(batch: object): void
      }
    }
    for (const batch of store.readBatches("unread")) {
      store.writeBatch({ ...batch, sentAt: new Date(Date.now() - 6 * 60_000).toISOString() })
    }
  })
  const { go } = await signIn()
  const view = (await (await go("/api/threads/unread")).json()) as ThreadView
  expect(view.sends[0]?.unread).toBe(true)
  expect(view.undelivered).toEqual([view.sends[0]?.id])
})
