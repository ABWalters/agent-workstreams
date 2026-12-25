// The one-time copy of the single hub from before each account had its own. Rows are read a few at
// a time (a file part is 1 MB) and written by primary key, so a copy that stopped can be run again.
// Subscriptions come too, so that one not heard from lapses and what it had not read goes to
// another. The mail budget stays behind.
export const COPIED_TABLES = [
  "threads",
  "block_sources",
  "archives",
  "events",
  "hub_batches",
  "reads",
  "asset_parts",
  "settings",
  "listeners",
]
const PAGE = 8

export type Row = Record<string, SqlStorageValue>
export type RowPage = { rows: Row[]; next: number | null }

export function readRows(sql: SqlStorage, table: string, after: number): RowPage {
  if (!COPIED_TABLES.includes(table)) throw new Error(`not a copied table: ${table}`)
  const found = sql
    .exec<Row>(
      `SELECT rowid AS _row, * FROM ${table} WHERE rowid > ? ORDER BY rowid LIMIT ?`,
      after,
      PAGE,
    )
    .toArray()
  const last = found.at(-1)?._row
  return {
    rows: found.map(({ _row, ...row }) => row),
    next: found.length < PAGE ? null : Number(last),
  }
}

export const countRows = (sql: SqlStorage): Record<string, number> =>
  Object.fromEntries(
    COPIED_TABLES.map((table) => [
      table,
      sql.exec<{ n: number }>(`SELECT count(*) AS n FROM ${table}`).one().n,
    ]),
  )

// Returns how many rows each table gave, or null where this hub has threads of its own or has
// been copied into before.
export async function copyHub(
  storage: DurableObjectStorage,
  read: (table: string, after: number) => Promise<RowPage>,
): Promise<Record<string, number> | null> {
  const { sql } = storage
  sql.exec("CREATE TABLE IF NOT EXISTS old_hub_copy (done INTEGER NOT NULL)")
  const [state] = sql.exec<{ done: number }>("SELECT done FROM old_hub_copy").toArray()
  if (state?.done) return null
  if (!state) {
    if (sql.exec("SELECT 1 FROM threads LIMIT 1").toArray().length > 0) return null
    sql.exec("INSERT INTO old_hub_copy (done) VALUES (0)")
  }
  const copied: Record<string, number> = {}
  for (const table of COPIED_TABLES) {
    copied[table] = 0
    for (let after: number | null = 0; after !== null; ) {
      const page: RowPage = await read(table, after)
      storage.transactionSync(() => {
        for (const row of page.rows) {
          const columns = Object.keys(row)
          sql.exec(
            `INSERT OR REPLACE INTO ${table} (${columns.join(", ")})
             VALUES (${columns.map(() => "?").join(", ")})`,
            ...columns.map((column) => row[column] as SqlStorageValue),
          )
        }
      })
      copied[table] += page.rows.length
      after = page.next
    }
  }
  sql.exec("UPDATE old_hub_copy SET done = 1")
  return copied
}
