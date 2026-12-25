// POST /admin/copy-old-hub, the one-time copy (infra/cloudflare/README.md). It exists only while
// COPY_OLD_HUB holds a random token, which the operator sends. It can do one thing: copy the old
// hub into the owner's, and count the rows of both.
import { accountOf } from "../auth/account.ts"
import type { Env } from "./env.ts"
import { hubOf, oldHub } from "./hubs.ts"

export const COPY_PATH = "/admin/copy-old-hub"

const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))

async function operator(env: Env, request: Request): Promise<boolean> {
  const token = env.COPY_OLD_HUB ?? ""
  if (token.length < 32) return false
  const sent = request.headers.get("authorization") ?? ""
  return crypto.subtle.timingSafeEqual(await digest(sent), await digest(`Bearer ${token}`))
}

export async function copyOldHub(env: Env, request: Request): Promise<Response> {
  if (!(await operator(env, request))) return new Response("Not found", { status: 404 })
  const hub = hubOf(env, await accountOf(env.DB, env.OWNER_EMAIL))
  const copied = await hub.copyOldHub()
  const counts = { old: await oldHub(env).countRows(), new: await hub.countRows() }
  // Refused once it has run, or where the hub has threads of its own. The counts still come.
  return Response.json({ copied, ...counts }, { status: copied ? 200 : 409 })
}
