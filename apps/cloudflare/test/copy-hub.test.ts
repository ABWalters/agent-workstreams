// The one-time copy of the single hub from before each account had its own.
import { runInDurableObject } from "cloudflare:test"
import { env } from "cloudflare:workers"
import type { Hub } from "@threadwrangler/rules"
import { expect, test } from "vitest"
import type { SqliteStore } from "../src/storage/sqlite-store.ts"
import { post, signIn } from "./support.ts"

type Inside = { hub: Hub; store: SqliteStore }

const inOldHub = <T>(work: (inside: Inside, state: DurableObjectState) => T) =>
  runInDurableObject(env.HUB.get(env.HUB.idFromName("hub")), (instance, state) =>
    work(instance as unknown as Inside, state),
  )

const copy = (go: Awaited<ReturnType<typeof signIn>>["go"]) => go("/api/copy-old-hub", post({}))

test("the old hub's threads are copied once, and it is left as it was", async () => {
  await inOldHub(({ hub }, state) => {
    for (let i = 0; i < 20; i++) hub.create({ id: `old-${i}`, title: `Old ${i}`, owner: null })
    // A file in parts, as a large picture is stored.
    for (let part = 0; part < 9; part++) {
      state.storage.sql.exec(
        "INSERT INTO asset_parts (thread, name, part, bytes) VALUES ('old-0', 'a.png', ?, ?)",
        part,
        new Uint8Array([part]).buffer,
      )
    }
  })
  const { go } = await signIn()
  // Not offered until the operator turns it on.
  expect((await copy(go)).status).toBe(404)

  env.COPY_OLD_HUB = "1"
  try {
    const done = (await (await copy(go)).json()) as { copied: Record<string, number> }
    expect(done.copied).toMatchObject({ threads: 20, asset_parts: 9 })
    const list = (await (await go("/api/threads")).json()) as unknown[]
    expect(list).toHaveLength(20)
    expect((await copy(go)).status).toBe(409)
  } finally {
    env.COPY_OLD_HUB = undefined
  }
  expect(await inOldHub(({ hub }) => hub.list().length)).toBe(20)
})
