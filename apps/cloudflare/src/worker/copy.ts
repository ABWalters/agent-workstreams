// POST /api/copy-old-hub, the one-time copy (infra/cloudflare/README.md). It exists only while
// COPY_OLD_HUB is set, and only for the owner, whose threads the old hub holds.
import { accountOf } from "../auth/account.ts"
import type { Env } from "./env.ts"
import { hubOf } from "./hubs.ts"

export const COPY_PATH = "/api/copy-old-hub"

export async function copyOldHub(env: Env, account: string): Promise<Response> {
  if (!env.COPY_OLD_HUB || account !== (await accountOf(env.DB, env.OWNER_EMAIL))) {
    return Response.json({ error: "no such route" }, { status: 404 })
  }
  const copied = await hubOf(env, account).copyOldHub()
  if (!copied) return Response.json({ error: "already copied, or not empty" }, { status: 409 })
  return Response.json({ copied })
}
