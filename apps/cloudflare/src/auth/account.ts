// Which hub is a user's own. The id names their Durable Object, so it comes only from a user a
// session or a token was verified for, never from the request. It is kept apart from Better Auth's
// user row, which signing everyone out deletes: the same address finds the same hub again.
export async function accountOf(db: D1Database, email: string): Promise<string> {
  const key = email.trim().toLowerCase()
  const find = db.prepare("SELECT id FROM hub_account WHERE email = ?").bind(key)
  const known = await find.first<string>("id")
  if (known) return known
  await db
    .prepare("INSERT OR IGNORE INTO hub_account (email, id) VALUES (?, ?)")
    .bind(key, crypto.randomUUID())
    .run()
  return (await find.first<string>("id")) as string
}
