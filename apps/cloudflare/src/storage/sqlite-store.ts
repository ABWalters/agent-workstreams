// The AnswerStore on a Durable Object's SQLite. Rows hold the record as JSON, with the columns the
// queries need beside it.
import type { Batch, BlockRef, Workstream } from "@status-hub/contract"
import type { AnswerStore, PageStore, Subscription } from "@status-hub/rules"

const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS workstreams (id TEXT PRIMARY KEY, json TEXT NOT NULL)",
  `CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, workstream TEXT NOT NULL,
    open INTEGER NOT NULL, json TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS batches_by_workstream ON batches (workstream)",
  `CREATE TABLE IF NOT EXISTS blocks (workstream TEXT NOT NULL, id TEXT NOT NULL,
    position INTEGER NOT NULL, source TEXT NOT NULL, json TEXT NOT NULL,
    PRIMARY KEY (workstream, id))`,
  `CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, workstream TEXT NOT NULL,
    session TEXT NOT NULL, seen_at TEXT NOT NULL)`,
]

// A push stream checks every second; do not write a row that often.
const TOUCH_EVERY_MS = 10_000

// `transaction` makes several statements one write (storage.transactionSync).
export function sqliteStore(
  sql: SqlStorage,
  transaction: (write: () => void) => void,
): AnswerStore & PageStore {
  for (const statement of SCHEMA) sql.exec(statement)
  const read = <T>(query: string, ...values: string[]): T[] =>
    [...sql.exec<{ json: string }>(query, ...values)].map((row) => JSON.parse(row.json) as T)

  return {
    workstreams: () => read<Workstream>("SELECT json FROM workstreams ORDER BY id"),
    workstream: (id) => read<Workstream>("SELECT json FROM workstreams WHERE id = ?", id)[0],
    insertWorkstream(w) {
      sql.exec("INSERT INTO workstreams (id, json) VALUES (?, ?)", w.id, JSON.stringify(w))
    },
    updateWorkstream(w) {
      sql.exec("UPDATE workstreams SET json = ? WHERE id = ?", JSON.stringify(w), w.id)
    },
    blocks: (workstream) =>
      [
        ...sql.exec<{ json: string; source: string }>(
          "SELECT json, source FROM blocks WHERE workstream = ? ORDER BY position",
          workstream,
        ),
      ].map((row) => ({ ref: JSON.parse(row.json) as BlockRef, source: row.source })),
    setBlocks(workstream, blocks) {
      transaction(() => {
        sql.exec("DELETE FROM blocks WHERE workstream = ?", workstream)
        blocks.forEach(({ ref, source }, position) => {
          sql.exec(
            "INSERT INTO blocks (workstream, id, position, source, json) VALUES (?, ?, ?, ?, ?)",
            workstream,
            ref.id,
            position,
            source,
            JSON.stringify(ref),
          )
        })
      })
    },
    batches: (ws) => read<Batch>("SELECT json FROM batches WHERE workstream = ?", ws),
    batch: (id) => read<Batch>("SELECT json FROM batches WHERE id = ?", id)[0],
    openBatches: () => read<Batch>("SELECT json FROM batches WHERE open = 1"),
    putBatch(b) {
      sql.exec(
        "INSERT OR REPLACE INTO batches (id, workstream, open, json) VALUES (?, ?, ?, ?)",
        b.id,
        b.workstream,
        b.pickedAt || b.state === "undone" ? 0 : 1,
        JSON.stringify(b),
      )
    },
    putSubscription(s) {
      sql.exec(
        "INSERT OR REPLACE INTO subscriptions (id, workstream, session, seen_at) VALUES (?, ?, ?, ?)",
        s.id,
        s.workstream,
        s.session,
        s.seenAt,
      )
    },
    touchSubscriptions(workstream, session, seenAt) {
      sql.exec(
        "UPDATE subscriptions SET seen_at = ? WHERE workstream = ? AND session = ? AND seen_at < ?",
        seenAt,
        workstream,
        session,
        new Date(Date.parse(seenAt) - TOUCH_EVERY_MS).toISOString(),
      )
    },
    dropSubscription(id) {
      sql.exec("DELETE FROM subscriptions WHERE id = ?", id)
    },
    subscriptions: (workstream) => [
      ...sql.exec<Subscription>(
        "SELECT id, workstream, session, seen_at AS seenAt FROM subscriptions WHERE workstream = ?",
        workstream,
      ),
    ],
  }
}
