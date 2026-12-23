// How often a sign-in code may be mailed to the owner, whoever asks and from wherever. It lives in
// the one Durable Object, whose synchronous SQL makes check and record one step.
const HOUR = 3_600_000
export const SEND_LIMITS = { cooldownMs: 60_000, perHour: 5, perDay: 20 }

export function sendBudget(sql: SqlStorage) {
  sql.exec("CREATE TABLE IF NOT EXISTS code_sends (at INTEGER NOT NULL)")
  return function take(now = Date.now()): boolean {
    sql.exec("DELETE FROM code_sends WHERE at <= ?", now - 24 * HOUR)
    const sent = sql
      .exec<{ at: number }>("SELECT at FROM code_sends")
      .toArray()
      .map((row) => row.at)
    if (sent.some((at) => now - at < SEND_LIMITS.cooldownMs)) return false
    if (sent.filter((at) => now - at < HOUR).length >= SEND_LIMITS.perHour) return false
    if (sent.length >= SEND_LIMITS.perDay) return false
    sql.exec("INSERT INTO code_sends (at) VALUES (?)", now)
    return true
  }
}
