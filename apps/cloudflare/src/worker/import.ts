// POST /api/import/thread and /api/import/asset: the owner brings threads over from another hub
// (the /import page). Behind the same guard as every /api route.
import { HubError, importThread, type ThreadRecord } from "@threadwrangler/rules"
import type { SqliteStore } from "../storage/sqlite-store.ts"

export const IMPORT_PREFIX = "/api/import/"
// A picture of 5 MB as base64, with room for the rest.
export const IMPORT_LIMIT = 8 * 1024 * 1024

export type Transaction = <T>(write: () => T) => T

export async function serveImport(
  store: SqliteStore,
  transaction: Transaction,
  request: Request,
): Promise<Response> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const what = new URL(request.url).pathname.slice(IMPORT_PREFIX.length)
  if (what === "thread") {
    const record = body?.record as ThreadRecord
    const outcome = transaction(() => importThread(store, record, body?.dry !== false))
    return Response.json({ outcome })
  }
  if (what === "asset") {
    const { thread, name, base64 } = body ?? {}
    if (typeof thread !== "string" || typeof name !== "string" || typeof base64 !== "string") {
      throw new HubError("send thread, name and base64")
    }
    if (!store.has(thread)) throw new HubError(`no thread "${thread}"`, 404)
    return Response.json({ added: store.restoreAsset(thread, name, base64) })
  }
  throw new HubError("no such route", 404)
}
