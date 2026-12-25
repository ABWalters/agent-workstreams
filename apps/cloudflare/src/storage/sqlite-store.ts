// The hub's storage in the Durable Object's SQLite. Every call is synchronous, as HubStore asks.
import type { Archive, Batch, HubEvent } from "@threadwrangler/contract"
import {
  ASSET_NAME,
  HubError,
  type HubStore,
  type Listener,
  type ListenerBook,
  type Page,
  type ReadRecord,
  storeHtml,
  storeNamed,
  storeUpload,
} from "@threadwrangler/rules"

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS threads (id TEXT PRIMARY KEY, json TEXT NOT NULL)",
  `CREATE TABLE IF NOT EXISTS block_sources (thread TEXT NOT NULL, id TEXT NOT NULL,
    mdx TEXT NOT NULL, PRIMARY KEY (thread, id))`,
  `CREATE TABLE IF NOT EXISTS archives (thread TEXT NOT NULL, id TEXT NOT NULL,
    json TEXT NOT NULL, PRIMARY KEY (thread, id))`,
  `CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT,
    thread TEXT NOT NULL, json TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS events_by_thread ON events (thread)",
  `CREATE TABLE IF NOT EXISTS hub_batches (thread TEXT NOT NULL, id TEXT NOT NULL,
    json TEXT NOT NULL, PRIMARY KEY (thread, id))`,
  "CREATE TABLE IF NOT EXISTS reads (thread TEXT PRIMARY KEY, json TEXT NOT NULL)",
  // A row holds at most 2 MB, so a larger file is split.
  `CREATE TABLE IF NOT EXISTS asset_parts (thread TEXT NOT NULL, name TEXT NOT NULL,
    part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (thread, name, part))`,
  "CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS listeners (id TEXT PRIMARY KEY, thread TEXT NOT NULL,
    session TEXT NOT NULL, seen_at INTEGER NOT NULL)`,
]
const TABLES = ["block_sources", "archives", "events", "hub_batches", "reads", "asset_parts"]
const PART_BYTES = 1024 * 1024

// `asset` answers with "<thread>/<name>", which readAsset takes.
export type SqliteStore = HubStore & {
  readAsset(ref: string): Uint8Array | undefined
  // An asset from another hub, under the name it had there. True when it was not here yet.
  restoreAsset(id: string, name: string, base64: string): boolean
}

export function sqliteStore(
  sql: SqlStorage,
  // Makes several statements one write (storage.transactionSync).
  transaction: (write: () => void) => void,
): SqliteStore {
  for (const statement of SCHEMA) sql.exec(statement)
  const rows = <T>(query: string, ...values: string[]): T[] =>
    [...sql.exec<{ json: string }>(query, ...values)].map((row) => JSON.parse(row.json) as T)
  const put = (table: string, thread: string, id: string, column: string, value: string) =>
    sql.exec(
      `INSERT OR REPLACE INTO ${table} (thread, id, ${column}) VALUES (?, ?, ?)`,
      thread,
      id,
      value,
    )
  const hasAsset = (thread: string, name: string) =>
    sql
      .exec("SELECT 1 FROM asset_parts WHERE thread = ? AND name = ? LIMIT 1", thread, name)
      .toArray().length > 0
  const saveAsset = (thread: string) => (bytes: Uint8Array, ext: string, name: string) => {
    transaction(() => {
      for (let part = 0; part * PART_BYTES < Math.max(1, bytes.length); part++) {
        sql.exec(
          "INSERT OR REPLACE INTO asset_parts (thread, name, part, bytes) VALUES (?, ?, ?, ?)",
          thread,
          name,
          part,
          new Uint8Array(bytes.subarray(part * PART_BYTES, (part + 1) * PART_BYTES)).buffer,
        )
      }
    })
    return name
  }
  // Pages stored before the whole hub ran here have no block list.
  const page = (raw: Page): Page => ({ ...raw, blocks: raw.blocks ?? [] })

  return {
    has: (id) => sql.exec("SELECT 1 FROM threads WHERE id = ?", id).toArray().length > 0,
    listIds: () =>
      [...sql.exec<{ id: string }>("SELECT id FROM threads ORDER BY id")].map((r) => r.id),
    readPage(id) {
      const found = rows<Page>("SELECT json FROM threads WHERE id = ?", id)[0]
      if (!found) throw new HubError(`no thread "${id}"`, 404)
      return page(found)
    },
    writePage(value) {
      sql.exec(
        "INSERT OR REPLACE INTO threads (id, json) VALUES (?, ?)",
        value.id,
        JSON.stringify(value),
      )
    },
    removeThread(id) {
      transaction(() => {
        sql.exec("DELETE FROM threads WHERE id = ?", id)
        sql.exec("DELETE FROM listeners WHERE thread = ?", id)
        for (const table of TABLES) sql.exec(`DELETE FROM ${table} WHERE thread = ?`, id)
      })
    },
    readBlock: (thread, block) =>
      [
        ...sql.exec<{ mdx: string }>(
          "SELECT mdx FROM block_sources WHERE thread = ? AND id = ?",
          thread,
          block,
        ),
      ][0]?.mdx,
    writeBlock: (thread, block, mdx) => {
      put("block_sources", thread, block, "mdx", mdx)
    },
    removeBlock: (thread, block) => {
      sql.exec("DELETE FROM block_sources WHERE thread = ? AND id = ?", thread, block)
    },
    readArchives: (thread) =>
      rows<Archive>("SELECT json FROM archives WHERE thread = ? ORDER BY id", thread),
    writeArchive: (thread, archive) => {
      put("archives", thread, archive.id, "json", JSON.stringify(archive))
    },
    appendEvent(thread, event) {
      sql.exec("INSERT INTO events (thread, json) VALUES (?, ?)", thread, JSON.stringify(event))
    },
    removeEvents(thread, drop) {
      const found = sql.exec<{ seq: number; json: string }>(
        "SELECT seq, json FROM events WHERE thread = ?",
        thread,
      )
      for (const row of found.toArray()) {
        if (drop(JSON.parse(row.json) as HubEvent)) {
          sql.exec("DELETE FROM events WHERE seq = ?", row.seq)
        }
      }
    },
    readEvents: (thread) =>
      rows<HubEvent>("SELECT json FROM events WHERE thread = ? ORDER BY seq", thread),
    readBatches: (thread) =>
      rows<Batch>("SELECT json FROM hub_batches WHERE thread = ? ORDER BY id", thread),
    writeBatch: (batch) => {
      put("hub_batches", batch.thread, batch.id, "json", JSON.stringify(batch))
    },
    tidyStartedAt(now) {
      sql.exec("INSERT OR IGNORE INTO settings (name, value) VALUES ('tidyStartedAt', ?)", now)
      return sql
        .exec<{ value: number }>("SELECT value FROM settings WHERE name = 'tidyStartedAt'")
        .one().value
    },
    loadReads: (id) => rows<ReadRecord>("SELECT json FROM reads WHERE thread = ?", id)[0] ?? null,
    saveReads(id, record) {
      sql.exec(
        "INSERT OR REPLACE INTO reads (thread, json) VALUES (?, ?)",
        id,
        JSON.stringify(record),
      )
    },
    asset: (id, name) =>
      ASSET_NAME.test(name) && hasAsset(id, name) ? `${id}/${name}` : undefined,
    hasAsset,
    assetBytes(id, name) {
      return this.readAsset(`${id}/${name}`)
    },
    readAsset(ref) {
      const [thread = "", name = ""] = ref.split("/")
      const parts = [
        ...sql.exec<{ bytes: ArrayBuffer }>(
          "SELECT bytes FROM asset_parts WHERE thread = ? AND name = ? ORDER BY part",
          thread,
          name,
        ),
      ]
      if (parts.length === 0) return undefined
      return new Uint8Array(Buffer.concat(parts.map((p) => new Uint8Array(p.bytes))))
    },
    restoreAsset(id, name, base64) {
      if (hasAsset(id, name)) return false
      storeNamed(saveAsset(id), name, base64)
      return true
    },
    uploadAsset: (id, name, base64) => storeUpload(saveAsset(id), name, base64),
    htmlAsset: (id, body) => storeHtml(saveAsset(id), body),
    importAsset(_id, file) {
      throw new HubError(
        `the hosted server cannot read "${file}" from your disk; upload it with put_asset and use asset=`,
      )
    },
  }
}

// A subscription not heard from for this long has ended.
export const LISTENER_TTL_MS = 60_000

// The `answers` subscriptions, kept across evictions.
export function sqliteListeners(sql: SqlStorage) {
  const all = () =>
    [
      ...sql.exec<{ id: string; thread: string; session: string; seenAt: number }>(
        "SELECT id, thread, session, seen_at AS seenAt FROM listeners ORDER BY rowid",
      ),
    ] as { id: string; thread: string; session: string; seenAt: number }[]
  const book: ListenerBook = {
    get: (id) => all().find((l) => l.id === id),
    set(id, { thread, session }: Listener) {
      sql.exec(
        "INSERT OR REPLACE INTO listeners (id, thread, session, seen_at) VALUES (?, ?, ?, ?)",
        id,
        thread,
        session,
        Date.now(),
      )
    },
    delete(id) {
      sql.exec("DELETE FROM listeners WHERE id = ?", id)
    },
    entries: () => all().map((l) => [l.id, l] as [string, Listener]),
  }
  return {
    book,
    heard(thread: string, session: string) {
      sql.exec(
        // A stream asks every second; do not write a row that often.
        "UPDATE listeners SET seen_at = ? WHERE thread = ? AND session = ? AND seen_at < ?",
        Date.now(),
        thread,
        session,
        Date.now() - LISTENER_TTL_MS / 6,
      )
    },
    lapsed: () =>
      all()
        .filter((l) => l.seenAt < Date.now() - LISTENER_TTL_MS)
        .map((l) => l.id),
  }
}
