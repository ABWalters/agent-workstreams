// The hub's storage in the Durable Object's SQLite. Every call is synchronous, as HubStore asks.
import type { Archive, Batch, HubEvent } from "@status-hub/contract"
import {
  ASSET_NAME,
  HubError,
  type HubStore,
  type Listener,
  type ListenerBook,
  type Page,
  type ReadRecord,
  storeHtml,
  storeUpload,
} from "@status-hub/rules"

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS workstreams (id TEXT PRIMARY KEY, json TEXT NOT NULL)",
  `CREATE TABLE IF NOT EXISTS block_sources (workstream TEXT NOT NULL, id TEXT NOT NULL,
    mdx TEXT NOT NULL, PRIMARY KEY (workstream, id))`,
  `CREATE TABLE IF NOT EXISTS archives (workstream TEXT NOT NULL, id TEXT NOT NULL,
    json TEXT NOT NULL, PRIMARY KEY (workstream, id))`,
  `CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT,
    workstream TEXT NOT NULL, json TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS events_by_workstream ON events (workstream)",
  `CREATE TABLE IF NOT EXISTS hub_batches (workstream TEXT NOT NULL, id TEXT NOT NULL,
    json TEXT NOT NULL, PRIMARY KEY (workstream, id))`,
  "CREATE TABLE IF NOT EXISTS reads (workstream TEXT PRIMARY KEY, json TEXT NOT NULL)",
  // A row holds at most 2 MB, so a larger file is split.
  `CREATE TABLE IF NOT EXISTS asset_parts (workstream TEXT NOT NULL, name TEXT NOT NULL,
    part INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (workstream, name, part))`,
  "CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS listeners (id TEXT PRIMARY KEY, workstream TEXT NOT NULL,
    session TEXT NOT NULL, seen_at INTEGER NOT NULL)`,
]
const TABLES = ["block_sources", "archives", "events", "hub_batches", "reads", "asset_parts"]
const PART_BYTES = 1024 * 1024

// `asset` answers with "<workstream>/<name>", which readAsset takes.
export type SqliteStore = HubStore & { readAsset(ref: string): Uint8Array | undefined }

export function sqliteStore(
  sql: SqlStorage,
  // Makes several statements one write (storage.transactionSync).
  transaction: (write: () => void) => void,
): SqliteStore {
  for (const statement of SCHEMA) sql.exec(statement)
  const rows = <T>(query: string, ...values: string[]): T[] =>
    [...sql.exec<{ json: string }>(query, ...values)].map((row) => JSON.parse(row.json) as T)
  const put = (table: string, workstream: string, id: string, column: string, value: string) =>
    sql.exec(
      `INSERT OR REPLACE INTO ${table} (workstream, id, ${column}) VALUES (?, ?, ?)`,
      workstream,
      id,
      value,
    )
  const hasAsset = (workstream: string, name: string) =>
    sql
      .exec("SELECT 1 FROM asset_parts WHERE workstream = ? AND name = ? LIMIT 1", workstream, name)
      .toArray().length > 0
  const saveAsset = (workstream: string) => (bytes: Uint8Array, ext: string, name: string) => {
    transaction(() => {
      for (let part = 0; part * PART_BYTES < Math.max(1, bytes.length); part++) {
        sql.exec(
          "INSERT OR REPLACE INTO asset_parts (workstream, name, part, bytes) VALUES (?, ?, ?, ?)",
          workstream,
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
    has: (id) => sql.exec("SELECT 1 FROM workstreams WHERE id = ?", id).toArray().length > 0,
    listIds: () =>
      [...sql.exec<{ id: string }>("SELECT id FROM workstreams ORDER BY id")].map((r) => r.id),
    readPage(id) {
      const found = rows<Page>("SELECT json FROM workstreams WHERE id = ?", id)[0]
      if (!found) throw new HubError(`no workstream "${id}"`, 404)
      return page(found)
    },
    writePage(value) {
      sql.exec(
        "INSERT OR REPLACE INTO workstreams (id, json) VALUES (?, ?)",
        value.id,
        JSON.stringify(value),
      )
    },
    removeWorkstream(id) {
      transaction(() => {
        sql.exec("DELETE FROM workstreams WHERE id = ?", id)
        sql.exec("DELETE FROM listeners WHERE workstream = ?", id)
        for (const table of TABLES) sql.exec(`DELETE FROM ${table} WHERE workstream = ?`, id)
      })
    },
    readBlock: (workstream, block) =>
      [
        ...sql.exec<{ mdx: string }>(
          "SELECT mdx FROM block_sources WHERE workstream = ? AND id = ?",
          workstream,
          block,
        ),
      ][0]?.mdx,
    writeBlock: (workstream, block, mdx) => {
      put("block_sources", workstream, block, "mdx", mdx)
    },
    removeBlock: (workstream, block) => {
      sql.exec("DELETE FROM block_sources WHERE workstream = ? AND id = ?", workstream, block)
    },
    readArchives: (workstream) =>
      rows<Archive>("SELECT json FROM archives WHERE workstream = ? ORDER BY id", workstream),
    writeArchive: (workstream, archive) => {
      put("archives", workstream, archive.id, "json", JSON.stringify(archive))
    },
    appendEvent(workstream, event) {
      sql.exec(
        "INSERT INTO events (workstream, json) VALUES (?, ?)",
        workstream,
        JSON.stringify(event),
      )
    },
    removeEvents(workstream, drop) {
      const found = sql.exec<{ seq: number; json: string }>(
        "SELECT seq, json FROM events WHERE workstream = ?",
        workstream,
      )
      for (const row of found.toArray()) {
        if (drop(JSON.parse(row.json) as HubEvent)) {
          sql.exec("DELETE FROM events WHERE seq = ?", row.seq)
        }
      }
    },
    readEvents: (workstream) =>
      rows<HubEvent>("SELECT json FROM events WHERE workstream = ? ORDER BY seq", workstream),
    readBatches: (workstream) =>
      rows<Batch>("SELECT json FROM hub_batches WHERE workstream = ? ORDER BY id", workstream),
    writeBatch: (batch) => {
      put("hub_batches", batch.workstream, batch.id, "json", JSON.stringify(batch))
    },
    tidyStartedAt(now) {
      sql.exec("INSERT OR IGNORE INTO settings (name, value) VALUES ('tidyStartedAt', ?)", now)
      return sql
        .exec<{ value: number }>("SELECT value FROM settings WHERE name = 'tidyStartedAt'")
        .one().value
    },
    loadReads: (id) =>
      rows<ReadRecord>("SELECT json FROM reads WHERE workstream = ?", id)[0] ?? null,
    saveReads(id, record) {
      sql.exec(
        "INSERT OR REPLACE INTO reads (workstream, json) VALUES (?, ?)",
        id,
        JSON.stringify(record),
      )
    },
    asset: (id, name) =>
      ASSET_NAME.test(name) && hasAsset(id, name) ? `${id}/${name}` : undefined,
    hasAsset,
    readAsset(ref) {
      const [workstream = "", name = ""] = ref.split("/")
      const parts = [
        ...sql.exec<{ bytes: ArrayBuffer }>(
          "SELECT bytes FROM asset_parts WHERE workstream = ? AND name = ? ORDER BY part",
          workstream,
          name,
        ),
      ]
      if (parts.length === 0) return undefined
      return new Uint8Array(Buffer.concat(parts.map((p) => new Uint8Array(p.bytes))))
    },
    uploadAsset: (id, name, base64) => storeUpload(saveAsset(id), name, base64),
    htmlAsset: (id, body) => storeHtml(saveAsset(id), body),
    importAsset(_id, file) {
      throw new HubError(
        `the hosted hub cannot read "${file}" from your disk; upload it with put_asset and use asset=`,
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
      ...sql.exec<{ id: string; workstream: string; session: string; seenAt: number }>(
        "SELECT id, workstream, session, seen_at AS seenAt FROM listeners ORDER BY rowid",
      ),
    ] as { id: string; workstream: string; session: string; seenAt: number }[]
  const book: ListenerBook = {
    get: (id) => all().find((l) => l.id === id),
    set(id, { workstream, session }: Listener) {
      sql.exec(
        "INSERT OR REPLACE INTO listeners (id, workstream, session, seen_at) VALUES (?, ?, ?, ?)",
        id,
        workstream,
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
    heard(workstream: string, session: string) {
      sql.exec(
        // A stream asks every second; do not write a row that often.
        "UPDATE listeners SET seen_at = ? WHERE workstream = ? AND session = ? AND seen_at < ?",
        Date.now(),
        workstream,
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
